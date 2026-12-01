import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  validationIssues,
  documents,
  invoices,
  correctionHistory,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeededDatabase } from "@/lib/pipeline-service";

export async function GET(req: NextRequest) {
  await ensureSeededDatabase();

  const { searchParams } = new URL(req.url);
  const severity = searchParams.get("severity") || "";
  const issueType = searchParams.get("issue_type") || "";
  const resolutionStatus = searchParams.get("resolution_status") || "";

  const allIssues = await db
    .select()
    .from(validationIssues)
    .orderBy(desc(validationIssues.createdAt));

  const allDocs = await db.select().from(documents);
  const allInvs = await db.select().from(invoices);
  const recentCorrections = await db
    .select()
    .from(correctionHistory)
    .orderBy(desc(correctionHistory.correctedAt))
    .limit(20);

  const docMap = new Map(allDocs.map((d) => [d.id, d]));
  const invMap = new Map(allInvs.map((i) => [i.id, i]));

  let enriched = allIssues.map((iss) => {
    const doc = docMap.get(iss.documentId);
    const inv = iss.invoiceId ? invMap.get(iss.invoiceId) : null;
    return {
      ...iss,
      filename: doc?.filename || `Document #${iss.documentId}`,
      fileType: doc?.fileType || "PDF",
      invoiceNumber: inv?.invoiceNumber || null,
      supplierName: inv?.supplierName || null,
      currency: inv?.currency || "USD",
    };
  });

  if (severity && severity !== "ALL") {
    enriched = enriched.filter((i) => i.severity === severity);
  }
  if (issueType && issueType !== "ALL") {
    enriched = enriched.filter((i) => i.issueType === issueType);
  }
  if (resolutionStatus && resolutionStatus !== "ALL") {
    enriched = enriched.filter((i) => i.resolutionStatus === resolutionStatus);
  }

  return NextResponse.json({
    items: enriched,
    total: enriched.length,
    summary: {
      open: allIssues.filter((i) => i.resolutionStatus === "open").length,
      resolved: allIssues.filter((i) => i.resolutionStatus === "resolved")
        .length,
      ignored: allIssues.filter((i) => i.resolutionStatus === "ignored").length,
      critical: allIssues.filter(
        (i) => i.severity === "critical" && i.resolutionStatus === "open"
      ).length,
      high: allIssues.filter(
        (i) => i.severity === "high" && i.resolutionStatus === "open"
      ).length,
    },
    recentCorrections,
  });
}
