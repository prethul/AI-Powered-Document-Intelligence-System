import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { documents, invoices, validationIssues, processingJobs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeededDatabase } from "@/lib/pipeline-service";

export async function GET(req: NextRequest) {
  await ensureSeededDatabase();

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const fileType = (searchParams.get("file_type") || "").toUpperCase();
  const processingStatus = searchParams.get("processing_status") || "";
  const validationStatus = searchParams.get("validation_status") || "";
  const sortBy = searchParams.get("sort_by") || "createdAt";
  const sortDir = searchParams.get("sort_dir") || "desc";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "25")));

  const allDocs = await db
    .select()
    .from(documents)
    .orderBy(desc(documents.createdAt));

  const allInvoices = await db.select().from(invoices);
  const allIssues = await db.select().from(validationIssues);
  const allJobs = await db
    .select()
    .from(processingJobs)
    .orderBy(desc(processingJobs.createdAt));

  const invByDoc = new Map(allInvoices.map((i) => [i.documentId, i]));
  const issuesByDoc = new Map<number, typeof allIssues>();
  for (const iss of allIssues) {
    const arr = issuesByDoc.get(iss.documentId) || [];
    arr.push(iss);
    issuesByDoc.set(iss.documentId, arr);
  }
  const jobByDoc = new Map<number, (typeof allJobs)[0]>();
  for (const j of allJobs) {
    if (!jobByDoc.has(j.documentId)) {
      jobByDoc.set(j.documentId, j);
    }
  }

  let enriched = allDocs.map((d) => {
    const inv = invByDoc.get(d.id);
    const docIssues = issuesByDoc.get(d.id) || [];
    const openIssuesCount = docIssues.filter(
      (i) => i.resolutionStatus === "open"
    ).length;
    const latestJob = jobByDoc.get(d.id);
    return {
      ...d,
      invoice: inv || null,
      openIssuesCount,
      totalIssuesCount: docIssues.length,
      latestJob: latestJob || null,
    };
  });

  if (search) {
    enriched = enriched.filter(
      (d) =>
        d.filename.toLowerCase().includes(search) ||
        (d.invoice?.invoiceNumber || "").toLowerCase().includes(search) ||
        (d.invoice?.supplierName || "").toLowerCase().includes(search) ||
        (d.invoice?.customerName || "").toLowerCase().includes(search)
    );
  }
  if (fileType && fileType !== "ALL") {
    enriched = enriched.filter((d) => d.fileType === fileType);
  }
  if (processingStatus && processingStatus !== "ALL") {
    enriched = enriched.filter((d) => d.processingStatus === processingStatus);
  }
  if (validationStatus && validationStatus !== "ALL") {
    enriched = enriched.filter((d) => d.validationStatus === validationStatus);
  }

  enriched.sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    if (sortBy === "filename") {
      return a.filename.localeCompare(b.filename) * dir;
    }
    if (sortBy === "fileSize") {
      return (a.fileSize - b.fileSize) * dir;
    }
    if (sortBy === "pageCount") {
      return (a.pageCount - b.pageCount) * dir;
    }
    const tA = new Date(a.createdAt).getTime();
    const tB = new Date(b.createdAt).getTime();
    return (tA - tB) * dir;
  });

  const total = enriched.length;
  const start = (page - 1) * limit;
  const paginated = enriched.slice(start, start + limit);

  return NextResponse.json({
    items: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
