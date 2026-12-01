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

  const hasOpenAI = Boolean(
    process.env.OPENAI_API_KEY &&
      !process.env.OPENAI_API_KEY.includes("your_") &&
      process.env.OPENAI_API_KEY.trim().length > 10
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
      openai: {
        configured: hasOpenAI,
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        embedding_model:
          process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
        mode: hasOpenAI
          ? "live_openai_structured_outputs"
          : "deterministic_schema_parser_fallback",
        setup_notice: hasOpenAI
          ? null
          : "Set OPENAI_API_KEY and OPENAI_MODEL in .env to enable live GPT-4o Structured Outputs and OpenAI Embeddings.",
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
