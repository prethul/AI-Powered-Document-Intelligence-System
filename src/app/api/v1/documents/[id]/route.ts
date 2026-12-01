import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documents,
  documentPages,
  invoices,
  invoiceLineItems,
  processingJobs,
  validationIssues,
  correctionHistory,
} from "@/db/schema";
import { eq, asc, desc } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const docId = Number(id);
  if (isNaN(docId)) {
    return NextResponse.json({ error: "Invalid document ID" }, { status: 400 });
  }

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
    .where(eq(validationIssues.documentId, docId))
    .orderBy(desc(validationIssues.createdAt));

  const jobs = await db
    .select()
    .from(processingJobs)
    .where(eq(processingJobs.documentId, docId))
    .orderBy(desc(processingJobs.createdAt));

  const corrections = await db
    .select()
    .from(correctionHistory)
    .where(eq(correctionHistory.documentId, docId))
    .orderBy(desc(correctionHistory.correctedAt));

  return NextResponse.json({
    document: doc,
    pages,
    invoice: invoice || null,
    lineItems,
    validationIssues: issues,
    jobs,
    correctionHistory: corrections,
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const docId = Number(id);
  if (isNaN(docId)) {
    return NextResponse.json({ error: "Invalid document ID" }, { status: 400 });
  }

  await db.delete(documents).where(eq(documents.id, docId));
  return NextResponse.json({ status: "deleted", id: docId });
}
