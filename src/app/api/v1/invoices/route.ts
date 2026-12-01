import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  invoices,
  documents,
  invoiceLineItems,
  validationIssues,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeededDatabase } from "@/lib/pipeline-service";

export async function GET(req: NextRequest) {
  await ensureSeededDatabase();

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const reviewStatus = searchParams.get("review_status") || "";
  const currency = (searchParams.get("currency") || "").toUpperCase();

  const allInvoices = await db
    .select()
    .from(invoices)
    .orderBy(desc(invoices.createdAt));
  const allDocs = await db.select().from(documents);
  const allLineItems = await db.select().from(invoiceLineItems);
  const allIssues = await db.select().from(validationIssues);

  const docMap = new Map(allDocs.map((d) => [d.id, d]));
  const linesByInv = new Map<number, typeof allLineItems>();
  for (const li of allLineItems) {
    const arr = linesByInv.get(li.invoiceId) || [];
    arr.push(li);
    linesByInv.set(li.invoiceId, arr);
  }
  const issuesByInv = new Map<number, typeof allIssues>();
  for (const iss of allIssues) {
    if (iss.invoiceId) {
      const arr = issuesByInv.get(iss.invoiceId) || [];
      arr.push(iss);
      issuesByInv.set(iss.invoiceId, arr);
    }
  }

  let items = allInvoices.map((inv) => {
    const doc = docMap.get(inv.documentId);
    const lines = linesByInv.get(inv.id) || [];
    const iss = issuesByInv.get(inv.id) || [];
    return {
      ...inv,
      filename: doc?.filename || `Document #${inv.documentId}`,
      fileType: doc?.fileType || "PDF",
      lineItemsCount: lines.length,
      lineItems: lines,
      openIssuesCount: iss.filter((i) => i.resolutionStatus === "open").length,
      validationIssues: iss,
    };
  });

  if (search) {
    items = items.filter(
      (i) =>
        (i.invoiceNumber || "").toLowerCase().includes(search) ||
        (i.supplierName || "").toLowerCase().includes(search) ||
        (i.customerName || "").toLowerCase().includes(search) ||
        i.filename.toLowerCase().includes(search)
    );
  }
  if (reviewStatus && reviewStatus !== "ALL") {
    items = items.filter((i) => i.reviewStatus === reviewStatus);
  }
  if (currency && currency !== "ALL") {
    items = items.filter((i) => (i.currency || "").toUpperCase() === currency);
  }

  return NextResponse.json({
    items,
    total: items.length,
  });
}
