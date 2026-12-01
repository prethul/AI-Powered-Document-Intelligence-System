import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documents,
  invoices,
  invoiceLineItems,
  validationIssues,
} from "@/db/schema";
import { eq, asc } from "drizzle-orm";

export async function GET(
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

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.documentId, docId));

  const lineItems = invoice
    ? await db
        .select()
        .from(invoiceLineItems)
        .where(eq(invoiceLineItems.invoiceId, invoice.id))
        .orderBy(asc(invoiceLineItems.lineNumber))
    : [];

  const issues = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.documentId, docId));

  return NextResponse.json({
    document_id: doc.id,
    filename: doc.filename,
    processing_status: doc.processingStatus,
    validation_status: doc.validationStatus,
    invoice: invoice || null,
    extracted_json: invoice?.extractedJson || null,
    line_items: lineItems,
    validation_issues: issues,
  });
}
