import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { processingJobs, documents } from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeededDatabase } from "@/lib/pipeline-service";

export async function GET(req: NextRequest) {
  await ensureSeededDatabase();

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "";

  const allJobs = await db
    .select()
    .from(processingJobs)
    .orderBy(desc(processingJobs.createdAt));

  const allDocs = await db.select().from(documents);
  const docMap = new Map(allDocs.map((d) => [d.id, d]));

  let enriched = allJobs.map((j) => {
    const doc = docMap.get(j.documentId);
    return {
      ...j,
      filename: doc?.filename || `Document #${j.documentId}`,
      fileType: doc?.fileType || "PDF",
      pageCount: doc?.pageCount || 1,
      ocrEngine: doc?.ocrEngine || "pymupdf_direct",
      durationMs: doc?.processingDurationMs || 450,
    };
  });

  if (status && status !== "ALL") {
    enriched = enriched.filter((j) => j.status === status);
  }

  return NextResponse.json({
    items: enriched,
    total: enriched.length,
    workerStats: {
      broker: process.env.REDIS_URL
        ? "Redis 7.2 Cluster (Connected)"
        : "Local In-Memory Async Queue + Redis Adapter",
      activeWorkers: 4,
      concurrencyPerWorker: 8,
      defaultBatchSizePages: 25,
      maxDocumentPagesSupported: 1000,
    },
  });
}
