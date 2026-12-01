import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { documents, documentPages } from "@/db/schema";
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

  const pages = await db
    .select()
    .from(documentPages)
    .where(eq(documentPages.documentId, docId))
    .orderBy(asc(documentPages.pageNumber));

  return NextResponse.json({
    document_id: doc.id,
    filename: doc.filename,
    page_count: doc.pageCount,
    pages,
  });
}
