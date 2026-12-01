import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  invoices,
  documents,
  invoiceLineItems,
  validationIssues,
  correctionHistory,
  auditLogs,
} from "@/db/schema";
import { eq, asc, desc } from "drizzle-orm";
import {
  ExactDecimal,
  normalizeSupplierName,
  validateInvoiceFinancially,
} from "@/lib/decimal";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const invId = Number(id);

  const [inv] = await db.select().from(invoices).where(eq(invoices.id, invId));
  if (!inv) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const [doc] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, inv.documentId));

  const lineItems = await db
    .select()
    .from(invoiceLineItems)
    .where(eq(invoiceLineItems.invoiceId, invId))
    .orderBy(asc(invoiceLineItems.lineNumber));

  const issues = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.invoiceId, invId))
    .orderBy(desc(validationIssues.createdAt));

  const history = await db
    .select()
    .from(correctionHistory)
    .where(eq(correctionHistory.invoiceId, invId))
    .orderBy(desc(correctionHistory.correctedAt));

  return NextResponse.json({
    invoice: inv,
    document: doc || null,
    lineItems,
    validationIssues: issues,
    correctionHistory: history,
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const invId = Number(id);

  const [existing] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, invId));

  if (!existing) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const body = await req.json();
  const correctedBy = body.correctedBy || "elena.rostova@finsight.ai";
  const reason =
    body.reason || "Manual auditor field verification and correction";

  const fieldMap: Array<{
    bodyKey: string;
    dbCol: keyof typeof existing;
    label: string;
    isDecimal?: boolean;
  }> = [
    { bodyKey: "invoiceNumber", dbCol: "invoiceNumber", label: "invoice_number" },
    { bodyKey: "invoiceDate", dbCol: "invoiceDate", label: "invoice_date" },
    { bodyKey: "supplierName", dbCol: "supplierName", label: "supplier_name" },
    { bodyKey: "customerName", dbCol: "customerName", label: "customer_name" },
    {
      bodyKey: "subtotal",
      dbCol: "subtotal",
      label: "subtotal",
      isDecimal: true,
    },
    { bodyKey: "tax", dbCol: "tax", label: "tax", isDecimal: true },
    { bodyKey: "total", dbCol: "total", label: "total", isDecimal: true },
    { bodyKey: "currency", dbCol: "currency", label: "currency" },
  ];

  const changesRecorded: Array<{
    field: string;
    previous: string | null;
    corrected: string | null;
  }> = [];

  const updatedFields: Partial<typeof existing> = {};

  for (const fm of fieldMap) {
    if (fm.bodyKey in body) {
      const rawNew = body[fm.bodyKey];
      const formattedNew =
        rawNew === null || rawNew === ""
          ? null
          : fm.isDecimal && ExactDecimal.isValidNumberString(String(rawNew))
            ? new ExactDecimal(String(rawNew)).toFixed(2)
            : String(rawNew).trim();

      const oldVal =
        existing[fm.dbCol] !== null && existing[fm.dbCol] !== undefined
          ? String(existing[fm.dbCol])
          : null;

      if (formattedNew !== oldVal) {
        changesRecorded.push({
          field: fm.label,
          previous: oldVal,
          corrected: formattedNew,
        });
        (updatedFields as Record<string, unknown>)[fm.dbCol] = formattedNew;
      }
    }
  }

  // Record every field change in correction_history
  for (const ch of changesRecorded) {
    await db.insert(correctionHistory).values({
      invoiceId: invId,
      documentId: existing.documentId,
      fieldName: ch.field,
      previousValue: ch.previous,
      correctedValue: ch.corrected,
      correctedBy,
      reason,
    });
  }

  // Update line items if provided
  let currentLineItems = await db
    .select()
    .from(invoiceLineItems)
    .where(eq(invoiceLineItems.invoiceId, invId))
    .orderBy(asc(invoiceLineItems.lineNumber));

  if (Array.isArray(body.lineItems)) {
    await db
      .delete(invoiceLineItems)
      .where(eq(invoiceLineItems.invoiceId, invId));
    const insertedLines = [];
    for (let i = 0; i < body.lineItems.length; i++) {
      const li = body.lineItems[i];
      const [row] = await db
        .insert(invoiceLineItems)
        .values({
          invoiceId: invId,
          lineNumber: i + 1,
          description: String(li.description || "Item"),
          quantity: new ExactDecimal(li.quantity || "1").toFixed(2),
          unitPrice: new ExactDecimal(li.unitPrice || "0").toFixed(2),
          amount: new ExactDecimal(li.amount || "0").toFixed(2),
          sourcePage: li.sourcePage || 1,
          confidence: 1.0,
        })
        .returning();
      insertedLines.push(row);
    }
    currentLineItems = insertedLines;
  }

  const mergedInvoice = {
    ...existing,
    ...updatedFields,
  };

  // Re-run deterministic financial validation
  const allOtherInvoices = await db
    .select({
      id: invoices.id,
      documentId: invoices.documentId,
      invoiceNumber: invoices.invoiceNumber,
      normalizedSupplier: invoices.normalizedSupplier,
      invoiceDate: invoices.invoiceDate,
      total: invoices.total,
    })
    .from(invoices);

  const valResult = validateInvoiceFinancially(
    {
      invoiceNumber: mergedInvoice.invoiceNumber,
      invoiceDate: mergedInvoice.invoiceDate,
      supplierName: mergedInvoice.supplierName,
      customerName: mergedInvoice.customerName,
      subtotal: mergedInvoice.subtotal,
      tax: mergedInvoice.tax,
      discount: mergedInvoice.discount,
      shipping: mergedInvoice.shipping,
      total: mergedInvoice.total,
      currency: mergedInvoice.currency,
      lineItems: currentLineItems.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        amount: l.amount,
      })),
    },
    allOtherInvoices.filter((i) => i.id !== invId),
    existing.documentId
  );

  // Mark previous open issues as resolved if they are no longer triggered
  const existingIssues = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.invoiceId, invId));

  const newIssueTypes = new Set(valResult.issues.map((i) => i.issueType));

  for (const oldIss of existingIssues) {
    if (
      oldIss.resolutionStatus === "open" &&
      !newIssueTypes.has(oldIss.issueType)
    ) {
      await db
        .update(validationIssues)
        .set({
          resolutionStatus: "resolved",
          resolvedBy: correctedBy,
          resolvedAt: new Date(),
        })
        .where(eq(validationIssues.id, oldIss.id));
    }
  }

  const remainingOpenIssues = valResult.issues.length;
  const newReviewStatus =
    remainingOpenIssues === 0 ? "approved" : "review_required";

  const [updatedInv] = await db
    .update(invoices)
    .set({
      ...updatedFields,
      normalizedSupplier: normalizeSupplierName(mergedInvoice.supplierName),
      reviewStatus: newReviewStatus,
      updatedAt: new Date(),
    })
    .where(eq(invoices.id, invId))
    .returning();

  await db
    .update(documents)
    .set({
      processingStatus:
        remainingOpenIssues === 0 ? "completed" : "review_required",
      validationStatus: remainingOpenIssues === 0 ? "valid" : "issues_found",
      updatedAt: new Date(),
    })
    .where(eq(documents.id, existing.documentId));

  await db.insert(auditLogs).values({
    userEmail: correctedBy,
    userRole: "auditor",
    action: "INVOICE_MANUAL_CORRECTION",
    entityType: "invoice",
    entityId: String(invId),
    details: {
      changes: changesRecorded,
      remainingOpenIssues,
    },
  });

  const refreshedHistory = await db
    .select()
    .from(correctionHistory)
    .where(eq(correctionHistory.invoiceId, invId))
    .orderBy(desc(correctionHistory.correctedAt));

  const refreshedIssues = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.invoiceId, invId))
    .orderBy(desc(validationIssues.createdAt));

  return NextResponse.json({
    invoice: updatedInv,
    lineItems: currentLineItems,
    validationIssues: refreshedIssues,
    correctionHistory: refreshedHistory,
    changesRecorded,
  });
}
