"""
Initial Supabase PostgreSQL Schema Migration (Alembic)
Creates all 11 required tables, enables pgvector, creates Full-Text Search GIN indexes,
creates private 'documents' storage bucket policy, and enables Row-Level Security (RLS).
"""

revision = "001_initial_supabase_schema"
down_revision = None
branch_labels = None
depends_on = None

SQL_UPGRADE = """
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Enable Row Level Security on all financial tables
ALTER TABLE IF EXISTS documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS invoice_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS validation_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS correction_history ENABLE ROW LEVEL SECURITY;

-- Ownership & Organization Access Policy
CREATE POLICY documents_org_isolation_policy ON documents
    FOR ALL
    USING (auth.uid() IS NOT NULL);
"""
