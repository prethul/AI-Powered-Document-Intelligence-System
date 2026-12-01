import { NextResponse } from "next/server";
import { pool } from "@/db";

export async function GET() {
  let dbConnected = false;
  let pgVersion = "";
  try {
    const res = await pool.query("SELECT version()");
    dbConnected = true;
    pgVersion = res.rows[0]?.version?.split(" ").slice(0, 2).join(" ") || "PostgreSQL";
  } catch {
    dbConnected = false;
  }

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const hasGemini = Boolean(
    geminiApiKey &&
      !geminiApiKey.startsWith("your_") &&
      geminiApiKey.length > 10
  );
  const hasGoogleDocAI = Boolean(
    process.env.GOOGLE_CLOUD_PROJECT &&
      process.env.GOOGLE_DOCUMENT_AI_PROCESSOR_ID &&
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  const hasSupabase = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY
  );
  const hasRedis = Boolean(process.env.REDIS_URL);

  return NextResponse.json({
    status: dbConnected ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
    services: {
      database: {
        status: dbConnected ? "connected" : "disconnected",
        engine: pgVersion || "PostgreSQL (Drizzle ORM / SQLAlchemy)",
        fts_enabled: true,
      },
      gemini: {
        configured: hasGemini,
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        embedding_model:
          process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
        mode: hasGemini
          ? "live_gemini_structured_outputs_and_embeddings"
          : "deterministic_schema_parser_fallback",
        setup_notice: hasGemini
          ? null
          : "Set GEMINI_API_KEY in .env to enable Gemini invoice extraction and embeddings.",
      },
      google_document_ai: {
        configured: hasGoogleDocAI,
        processor_id: process.env.GOOGLE_DOCUMENT_AI_PROCESSOR_ID || null,
        mode: hasGoogleDocAI
          ? "live_google_document_ai"
          : "tesseract_and_pymupdf_fallback",
        setup_notice: hasGoogleDocAI
          ? null
          : "Set GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, GOOGLE_DOCUMENT_AI_PROCESSOR_ID, and GOOGLE_APPLICATION_CREDENTIALS for Google Cloud Document AI OCR.",
      },
      supabase: {
        configured: hasSupabase,
        mode: hasSupabase
          ? "supabase_cloud_connected"
          : "local_postgresql_and_storage_bucket",
        setup_notice: hasSupabase
          ? null
          : "Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY to connect external Supabase Auth & Storage.",
      },
      redis_celery: {
        configured: hasRedis,
        broker_url: process.env.REDIS_URL ? "configured" : "in_process_async_worker",
      },
    },
  });
}
