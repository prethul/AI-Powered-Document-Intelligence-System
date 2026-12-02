import { NextRequest, NextResponse } from "next/server";
import { db, pool } from "@/db";
import {
  documents,
  invoices,
  documentPages,
  documentEmbeddings,
} from "@/db/schema";
import { ensureSeededDatabase } from "@/lib/pipeline-service";
import {
  computeTextEmbedding,
  cosineSimilarity,
  getEmbeddingModelIdentifier,
} from "@/lib/document-processor";
import { ExactDecimal } from "@/lib/decimal";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || searchParams.get("query") || "").trim();
  const mode = (searchParams.get("mode") || "keyword").toLowerCase(); // keyword | semantic | hybrid
  const invoiceNumber = (searchParams.get("invoice_number") || "").trim().toLowerCase();
  const supplier = (searchParams.get("supplier") || "").trim().toLowerCase();
  const customer = (searchParams.get("customer") || "").trim().toLowerCase();
  const currency = (searchParams.get("currency") || "").trim().toUpperCase();
  const minAmount = searchParams.get("min_amount") || "";
  const maxAmount = searchParams.get("max_amount") || "";
  const dateFrom = searchParams.get("date_from") || "";
  const dateTo = searchParams.get("date_to") || "";

  if (!["keyword", "semantic", "hybrid"].includes(mode)) {
    return NextResponse.json(
      { error: "mode must be one of: keyword, semantic, hybrid" },
      { status: 400 }
    );
  }
  if (
    (minAmount && !ExactDecimal.isValidNumberString(minAmount)) ||
    (maxAmount && !ExactDecimal.isValidNumberString(maxAmount))
  ) {
    return NextResponse.json(
      { error: "min_amount and max_amount must be valid decimal amounts" },
      { status: 400 }
    );
  }
  if (
    minAmount &&
    maxAmount &&
    new ExactDecimal(maxAmount).lte(new ExactDecimal(minAmount)) &&
    !new ExactDecimal(minAmount).lte(new ExactDecimal(maxAmount))
  ) {
    return NextResponse.json(
      { error: "min_amount cannot be greater than max_amount" },
      { status: 400 }
    );
  }

  await ensureSeededDatabase();

  const allDocs = await db.select().from(documents);
  const allInvs = await db.select().from(invoices);
  const allPages = await db.select().from(documentPages);

  const invByDoc = new Map(allInvs.map((i) => [i.documentId, i]));
  const pagesByDoc = new Map<number, typeof allPages>();
  for (const p of allPages) {
    const arr = pagesByDoc.get(p.documentId) || [];
    arr.push(p);
    pagesByDoc.set(p.documentId, arr);
  }

  // PostgreSQL Full-Text Search rank map when query is provided
  const ftsRankByDoc = new Map<number, number>();
  if (query) {
    const ftsSql = `
      SELECT dp.document_id,
             MAX(ts_rank(to_tsvector('english', dp.extracted_text), plainto_tsquery('english', $1))) AS rank
      FROM document_pages dp
      WHERE to_tsvector('english', dp.extracted_text) @@ plainto_tsquery('english', $1)
      GROUP BY dp.document_id
    `;
    const ftsRes = await pool.query(ftsSql, [query]);
    for (const row of ftsRes.rows) {
      ftsRankByDoc.set(Number(row.document_id), Number(row.rank || 0.5) + 0.5);
    }
  }

  // Semantic Vector Search similarity map when mode is semantic or hybrid
  const semanticScoreByDoc = new Map<number, { score: number; snippet: string }>();
  let compatibleEmbeddingCount = 0;
  if (query && (mode === "semantic" || mode === "hybrid")) {
    const queryVec = await computeTextEmbedding(query, "RETRIEVAL_QUERY");
    const queryEmbeddingModel = getEmbeddingModelIdentifier();
    const allEmbeds = await db.select().from(documentEmbeddings);
    for (const emb of allEmbeds) {
      if (
        emb.embedding.length !== queryVec.length ||
        emb.metadata?.embedding_model !== queryEmbeddingModel
      ) {
        continue;
      }
      compatibleEmbeddingCount += 1;
      const sim = cosineSimilarity(queryVec, emb.embedding);
      const prev = semanticScoreByDoc.get(emb.documentId);
      if (!prev || sim > prev.score) {
        semanticScoreByDoc.set(emb.documentId, {
          score: Number(sim.toFixed(4)),
          snippet: emb.chunkText.slice(0, 320),
        });
      }
    }
  }

  const results = [];

  for (const doc of allDocs) {
    const inv = invByDoc.get(doc.id);
    const pages = pagesByDoc.get(doc.id) || [];
    const fullText = pages.map((p) => p.extractedText).join("\n");

    // Apply structured field filters first
    if (
      invoiceNumber &&
      !(inv?.invoiceNumber || "").toLowerCase().includes(invoiceNumber)
    ) {
      continue;
    }
    if (supplier && !(inv?.supplierName || "").toLowerCase().includes(supplier)) {
      continue;
    }
    if (customer && !(inv?.customerName || "").toLowerCase().includes(customer)) {
      continue;
    }
    if (
      currency &&
      currency !== "ALL" &&
      (inv?.currency || "").toUpperCase() !== currency
    ) {
      continue;
    }
    if (minAmount && ExactDecimal.isValidNumberString(minAmount)) {
      const minDec = new ExactDecimal(minAmount);
      const totDec = new ExactDecimal(inv?.total || "0");
      if (!minDec.lte(totDec)) continue;
    }
    if (maxAmount && ExactDecimal.isValidNumberString(maxAmount)) {
      const maxDec = new ExactDecimal(maxAmount);
      const totDec = new ExactDecimal(inv?.total || "0");
      if (!totDec.lte(maxDec)) continue;
    }
    if (dateFrom && inv?.invoiceDate && inv.invoiceDate < dateFrom) {
      continue;
    }
    if (dateTo && inv?.invoiceDate && inv.invoiceDate > dateTo) {
      continue;
    }

    // Score calculation
    let score = 1.0;
    let snippet = fullText.slice(0, 260);
    const qLower = query.toLowerCase();

    if (query) {
      const ftsRank = ftsRankByDoc.get(doc.id) || 0;
      const lexicalMatch =
        doc.filename.toLowerCase().includes(qLower) ||
        (inv?.invoiceNumber || "").toLowerCase().includes(qLower) ||
        (inv?.supplierName || "").toLowerCase().includes(qLower) ||
        (inv?.customerName || "").toLowerCase().includes(qLower) ||
        fullText.toLowerCase().includes(qLower);

      const semEntry = semanticScoreByDoc.get(doc.id);
      const semScore = semEntry?.score || 0;

      if (mode === "keyword") {
        if (!lexicalMatch && ftsRank === 0) continue;
        score = Math.min(0.99, Math.max(0.65, ftsRank || 0.85));
      } else if (mode === "semantic") {
        if (semScore < 0.08 && !lexicalMatch) continue;
        score = Math.min(
          0.99,
          Number((semScore * 0.75 + (lexicalMatch ? 0.24 : 0)).toFixed(3))
        );
        if (semEntry?.snippet) snippet = semEntry.snippet;
      } else {
        // hybrid
        if (!lexicalMatch && ftsRank === 0 && semScore < 0.1) continue;
        score = Math.min(
          0.99,
          Number(
            (Math.max(ftsRank, lexicalMatch ? 0.8 : 0) * 0.6 + semScore * 0.4).toFixed(
              3
            )
          )
        );
      }

      // Extract matching snippet context
      const matchIdx = fullText.toLowerCase().indexOf(qLower);
      if (matchIdx >= 0) {
        const start = Math.max(0, matchIdx - 60);
        snippet = fullText.slice(start, start + 260);
      }
    }

    results.push({
      document: doc,
      invoice: inv || null,
      relevanceScore: Number(score.toFixed(3)),
      searchMode: mode,
      snippet,
      pageCount: doc.pageCount,
    });
  }

  results.sort((a, b) => b.relevanceScore - a.relevanceScore);

  return NextResponse.json({
    query,
    mode,
    count: results.length,
    semantic_search_status:
      mode === "keyword"
        ? null
        : compatibleEmbeddingCount > 0
          ? "ready"
          : "no_compatible_embeddings",
    embeddingEngine:
      getEmbeddingModelIdentifier() === "local-feature-hashing-64"
        ? "Deterministic Vector Feature Hashing + PostgreSQL FTS"
        : `Gemini (${getEmbeddingModelIdentifier()})`,
    items: results,
  });
}
