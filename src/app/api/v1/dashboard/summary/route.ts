import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documents,
  invoices,
  processingJobs,
  validationIssues,
  auditLogs,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import {
  ensureSeededDatabase,
  seedEnterpriseDataset,
} from "@/lib/pipeline-service";

let skipAutoSeed = false;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const forceEmpty = searchParams.get("empty") === "true";

  if (!skipAutoSeed && !forceEmpty) {
    await ensureSeededDatabase();
  }

  const allDocs = await db
    .select()
    .from(documents)
    .orderBy(desc(documents.createdAt));

  const allInvoices = await db
    .select()
    .from(invoices)
    .orderBy(desc(invoices.createdAt));

  const allIssues = await db
    .select()
    .from(validationIssues)
    .orderBy(desc(validationIssues.createdAt));

  const allJobs = await db
    .select()
    .from(processingJobs)
    .orderBy(desc(processingJobs.createdAt))
    .limit(15);

  const totalDocuments = allDocs.length;
  const successfullyProcessed = allDocs.filter(
    (d) =>
      d.processingStatus === "completed" ||
      d.processingStatus === "review_required"
  ).length;
  const strictlyClean = allDocs.filter(
    (d) => d.processingStatus === "completed" && d.validationStatus === "valid"
  ).length;
  const processing = allDocs.filter(
    (d) => d.processingStatus === "processing" || d.processingStatus === "queued"
  ).length;
  const failedDocuments = allDocs.filter(
    (d) => d.processingStatus === "failed"
  ).length;
  const reviewRequiredCount = allDocs.filter(
    (d) => d.processingStatus === "review_required"
  ).length;

  const totalInvoices = allInvoices.length;
  const openIssues = allIssues.filter((i) => i.resolutionStatus === "open");
  const validationIssuesCount = openIssues.length;
  const duplicateDocuments = allInvoices.filter((inv) => inv.isDuplicate).length;

  // Format Breakdown Chart Data from real DB records
  const formatCounts: Record<
    string,
    { format: string; total: number; valid: number; issues: number; failed: number }
  > = {};
  for (const doc of allDocs) {
    if (!formatCounts[doc.fileType]) {
      formatCounts[doc.fileType] = {
        format: doc.fileType,
        total: 0,
        valid: 0,
        issues: 0,
        failed: 0,
      };
    }
    formatCounts[doc.fileType].total += 1;
    if (doc.processingStatus === "failed") {
      formatCounts[doc.fileType].failed += 1;
    } else if (doc.validationStatus === "issues_found") {
      formatCounts[doc.fileType].issues += 1;
    } else {
      formatCounts[doc.fileType].valid += 1;
    }
  }

  // Issue Type Breakdown from real DB records
  const issueTypeMap: Record<string, number> = {};
  for (const iss of allIssues) {
    issueTypeMap[iss.issueType] = (issueTypeMap[iss.issueType] || 0) + 1;
  }
  const issueDistribution = Object.entries(issueTypeMap).map(
    ([type, count]) => ({
      type,
      count,
    })
  );

  // Join jobs with document filenames
  const docMap = new Map(allDocs.map((d) => [d.id, d]));
  const recentActivity = allJobs.map((j) => ({
    ...j,
    filename: docMap.get(j.documentId)?.filename || `Document #${j.documentId}`,
    fileType: docMap.get(j.documentId)?.fileType || "PDF",
  }));

  const latestValidationIssues = allIssues.slice(0, 8).map((iss) => ({
    ...iss,
    filename:
      docMap.get(iss.documentId)?.filename || `Document #${iss.documentId}`,
  }));

  return NextResponse.json({
    metrics: {
      totalDocuments,
      successfullyProcessed,
      strictlyClean,
      processing,
      failedDocuments,
      reviewRequiredCount,
      totalInvoices,
      validationIssues: validationIssuesCount,
      totalValidationIssuesAllTime: allIssues.length,
      duplicateDocuments,
    },
    charts: {
      byFormat: Object.values(formatCounts),
      issueDistribution,
      statusBreakdown: [
        { name: "Verified Clean", count: strictlyClean, color: "#10b981" },
        { name: "Review Required", count: reviewRequiredCount, color: "#f59e0b" },
        { name: "Processing", count: processing, color: "#6366f1" },
        { name: "Failed", count: failedDocuments, color: "#ef4444" },
      ],
    },
    recentUploads: allDocs.slice(0, 8),
    recentActivity,
    latestValidationIssues,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  if (body.action === "clear_all") {
    skipAutoSeed = true;
    await db.delete(documents);
    await db.delete(auditLogs);
    return NextResponse.json({
      status: "cleared",
      message: "All documents and invoices cleared. Empty state active.",
    });
  }
  if (body.action === "seed_sample_data") {
    skipAutoSeed = false;
    const count = await db.select().from(documents);
    if (count.length === 0) {
      await seedEnterpriseDataset();
    }
    return NextResponse.json({
      status: "seeded",
      message: "Sample enterprise dataset loaded into PostgreSQL.",
    });
  }
  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
