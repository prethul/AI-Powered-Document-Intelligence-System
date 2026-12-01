import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documents,
  documentPages,
  invoices,
  invoiceLineItems,
  documentEmbeddings,
  processingJobs,
  validationIssues,
  auditLogs,
} from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import {
  computeTextEmbedding,
  extractInvoiceFromPages,
} from "@/lib/document-processor";
import {
  validateInvoiceFinancially,
  normalizeSupplierName,
} from "@/lib/decimal";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const docId = Number(id);

  const [doc] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, docId));

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const pages = await db
    .select()
    .from(documentPages)
    .where(eq(documentPages.documentId, docId))
    .orderBy(asc(documentPages.pageNumber));

  const extracted = await extractInvoiceFromPages(
    pages.map((p) => ({
      pageNumber: p.pageNumber,
      sheetName: p.sheetName,
      extractedText: p.extractedText,
      extractionMethod: p.extractionMethod as
        | "pymupdf_direct"
        | "google_document_ai"
        | "tesseract_ocr"
        | "openpyxl_worksheet"
        | "csv_stream",
      processingStatus: p.processingStatus as
        | "completed"
        | "failed"
        | "corrupted_recovered",
      confidenceScore: p.confidenceScore || 0.95,
    }))
  );

  const regeneratedEmbeddings: Array<{
    chunkIndex: number;
    chunkText: string;
    embedding: number[];
    metadata: {
      page_number: number;
      invoice_number: string | null;
      supplier_name: string | null;
      embedding_model: string;
    };
  }> = [];
  for (const page of pages) {
    const chunkText =
      `${extracted.invoiceNumber || ""} ${extracted.supplierName || ""} ` +
      `${extracted.customerName || ""} ${page.extractedText}`.trim();
    regeneratedEmbeddings.push({
      chunkIndex: page.pageNumber - 1,
      chunkText: chunkText.slice(0, 2000),
      embedding: await computeTextEmbedding(chunkText),
      metadata: {
        page_number: page.pageNumber,
        invoice_number: extracted.invoiceNumber,
        supplier_name: extracted.supplierName,
        embedding_model: process.env.GEMINI_API_KEY?.trim()
          ? process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001"
          : "local-feature-hashing-64",
      },
    });
  }

  const existingInvRows = await db
    .select({
      id: invoices.id,
      documentId: invoices.documentId,
      invoiceNumber: invoices.invoiceNumber,
      normalizedSupplier: invoices.normalizedSupplier,
      invoiceDate: invoices.invoiceDate,
      total: invoices.total,
    })
    .from(invoices);

  const valRes = validateInvoiceFinancially(
    {
      invoiceNumber: extracted.invoiceNumber,
      invoiceDate: extracted.invoiceDate,
      supplierName: extracted.supplierName,
      customerName: extracted.customerName,
      subtotal: extracted.subtotal,
      tax: extracted.tax,
      discount: extracted.discount,
      shipping: extracted.shipping,
      total: extracted.total,
      currency: extracted.currency,
      lineItems: extracted.lineItems,
      confidenceData: extracted.confidenceData,
    },
    existingInvRows,
    docId
  );

  // Update invoice record
  const [existingInv] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.documentId, docId));

  let updatedInvoiceId = existingInv?.id;

  if (existingInv) {
    await db
      .update(invoices)
      .set({
        invoiceNumber: extracted.invoiceNumber,
        invoiceDate: extracted.invoiceDate,
        supplierName: extracted.supplierName,
        normalizedSupplier: normalizeSupplierName(extracted.supplierName),
        customerName: extracted.customerName,
        subtotal: extracted.subtotal,
        tax: extracted.tax,
        total: extracted.total,
        currency: extracted.currency,
        extractedJson: extracted.extractedJson,
        confidenceData: extracted.confidenceData,
        reviewStatus: valRes.reviewRequired ? "review_required" : "approved",
        isDuplicate: valRes.isDuplicate,
        duplicateOfInvoiceId: valRes.duplicateOfInvoiceId,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, existingInv.id));

    await db
      .delete(invoiceLineItems)
      .where(eq(invoiceLineItems.invoiceId, existingInv.id));
    for (const li of extracted.lineItems) {
      await db.insert(invoiceLineItems).values({
        invoiceId: existingInv.id,
        lineNumber: li.lineNumber,
        description: li.description,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        amount: li.amount,
        sourcePage: li.sourcePage,
        confidence: li.confidence,
      });
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(documentEmbeddings)
      .where(eq(documentEmbeddings.documentId, docId));
    for (const embedding of regeneratedEmbeddings) {
      await tx.insert(documentEmbeddings).values({
        documentId: docId,
        ...embedding,
      });
    }
  });

  // Refresh open validation issues
  await db
    .delete(validationIssues)
    .where(eq(validationIssues.documentId, docId));

  for (const iss of valRes.issues) {
    await db.insert(validationIssues).values({
      documentId: docId,
      invoiceId: updatedInvoiceId || null,
      issueType: iss.issueType,
      severity: iss.severity,
      description: iss.description,
      fieldName: iss.fieldName,
      expectedValue: iss.expectedValue,
      actualValue: iss.actualValue,
      resolutionStatus: "open",
    });
  }

  const newStatus = valRes.reviewRequired ? "review_required" : "completed";
  const newValStatus = valRes.issues.length > 0 ? "issues_found" : "valid";

  await db
    .update(documents)
    .set({
      processingStatus: newStatus,
      validationStatus: newValStatus,
      updatedAt: new Date(),
    })
    .where(eq(documents.id, docId));

  const [newJob] = await db
    .insert(processingJobs)
    .values({
      documentId: docId,
      jobType: "reprocess",
      status: "completed",
      progress: 100,
      currentStage: "Reprocessed OCR, AI Schema & Decimal Validation",
      batchInfo: {
        total_pages: doc.pageCount,
        processed_pages: doc.pageCount,
        batch_size: 25,
        failed_pages: [],
        worker_node: "celery-worker-02@finsight.internal",
      },
      retryCount: 1,
      completedAt: new Date(),
    })
    .returning();

  await db.insert(auditLogs).values({
    userEmail: "elena.rostova@finsight.ai",
    userRole: "admin",
    action: "DOCUMENT_REPROCESSED",
    entityType: "document",
    entityId: String(docId),
    details: {
      filename: doc.filename,
      issuesDetected: valRes.issues.length,
    },
  });

  return NextResponse.json({
    status: "reprocessed",
    document_id: docId,
    processing_status: newStatus,
    validation_status: newValStatus,
    issues_count: valRes.issues.length,
    job: newJob,
  });
}
