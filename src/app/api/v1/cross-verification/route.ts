import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  documentRelations,
  crossVerificationResults,
  documents,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import {
  ensureSeededDatabase,
  executeAndSaveCrossVerification,
} from "@/lib/pipeline-service";

export async function GET() {
  await ensureSeededDatabase();

  const relations = await db
    .select()
    .from(documentRelations)
    .orderBy(desc(documentRelations.createdAt));

  const allDocs = await db.select().from(documents);
  const docMap = new Map(allDocs.map((d) => [d.id, d]));

  const allFieldResults = await db.select().from(crossVerificationResults);
  const resultsByRel = new Map<number, typeof allFieldResults>();
  for (const r of allFieldResults) {
    const arr = resultsByRel.get(r.relationId) || [];
    arr.push(r);
    resultsByRel.set(r.relationId, arr);
  }

  const enriched = relations.map((rel) => ({
    ...rel,
    sourceDocument: docMap.get(rel.sourceDocumentId) || null,
    targetDocument: docMap.get(rel.targetDocumentId) || null,
    results: resultsByRel.get(rel.id) || [],
  }));

  return NextResponse.json({
    items: enriched,
    total: enriched.length,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sourceId = Number(body.source_document_id || body.sourceDocumentId);
    const targetId = Number(body.target_document_id || body.targetDocumentId);

    if (!sourceId || !targetId) {
      return NextResponse.json(
        { error: "Both source_document_id and target_document_id are required." },
        { status: 400 }
      );
    }
    if (sourceId === targetId) {
      return NextResponse.json(
        { error: "Please select two distinct documents to cross-verify." },
        { status: 400 }
      );
    }

    const result = await executeAndSaveCrossVerification(sourceId, targetId);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Cross-verification execution failed",
      },
      { status: 500 }
    );
  }
}
