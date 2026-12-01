import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { documents, processingJobs } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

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

  const jobs = await db
    .select()
    .from(processingJobs)
    .where(eq(processingJobs.documentId, docId))
    .orderBy(desc(processingJobs.createdAt));

  return NextResponse.json({
    document_id: doc.id,
    filename: doc.filename,
    processing_status: doc.processingStatus,
    validation_status: doc.validationStatus,
    page_count: doc.pageCount,
    latest_job: jobs[0] || null,
    job_history: jobs,
  });
}
