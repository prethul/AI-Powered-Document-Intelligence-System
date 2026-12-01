import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documentRelations,
  crossVerificationResults,
  documents,
} from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const relId = Number(id);

  const [rel] = await db
    .select()
    .from(documentRelations)
    .where(eq(documentRelations.id, relId));

  if (!rel) {
    return NextResponse.json(
      { error: "Cross-verification record not found" },
      { status: 404 }
    );
  }

  const [srcDoc] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, rel.sourceDocumentId));
  const [tgtDoc] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, rel.targetDocumentId));

  const results = await db
    .select()
    .from(crossVerificationResults)
    .where(eq(crossVerificationResults.relationId, relId));

  return NextResponse.json({
    relation: rel,
    sourceDocument: srcDoc || null,
    targetDocument: tgtDoc || null,
    results,
  });
}
