# AI-Powered-Document-Intelligence-System

An enterprise SaaS platform that automates business document processing, OCR extraction, Gemini structured invoice parsing and embeddings, deterministic Decimal financial validation, duplicate detection, PDF-to-Excel cross-document verification, and hybrid full-text + vector semantic search.

---

## 1. Project Folder Structure

```text
ai-document-intelligence/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── health/route.ts
│   │   │   └── v1/
│   │   │       ├── analytics/route.ts
│   │   │       ├── cross-verification/route.ts
│   │   │       ├── cross-verification/[id]/route.ts
│   │   │       ├── dashboard/summary/route.ts
│   │   │       ├── documents/route.ts
│   │   │       ├── documents/upload/route.ts
│   │   │       ├── documents/[id]/route.ts
│   │   │       ├── documents/[id]/pages/route.ts
│   │   │       ├── documents/[id]/reprocess/route.ts
│   │   │       ├── documents/[id]/results/route.ts
│   │   │       ├── documents/[id]/status/route.ts
│   │   │       ├── health/route.ts
│   │   │       ├── invoices/route.ts
│   │   │       ├── invoices/[id]/route.ts
│   │   │       ├── invoices/[id]/line-items/route.ts
│   │   │       ├── jobs/route.ts
│   │   │       ├── search/route.ts
│   │   │       └── validation/issues/route.ts
│   │   │       └── validation/issues/[id]/route.ts
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── DocumentDetailsView.tsx
│   │   └── EnterpriseModulesView.tsx
│   ├── db/
│   │   ├── index.ts
│   │   └── schema.ts
│   ├── lib/
│   │   ├── cross-verification.ts
│   │   ├── decimal.ts
│   │   ├── document-processor.ts
│   │   └── pipeline-service.ts
│   └── types/
│       └── intelligence.ts
├── backend/
│   ├── alembic/versions/001_initial_supabase_schema.py
│   ├── app/
│   │   ├── core/config.py
│   │   ├── models/entities.py
│   │   ├── processors/
│   │   │   ├── pdf_processor.py
│   │   │   ├── image_processor.py
│   │   │   ├── excel_processor.py
│   │   │   └── csv_processor.py
│   │   ├── schemas/invoice.py
│   │   ├── services/gemini_service.py
│   │   ├── validators/financial_validator.py
│   │   ├── workers/celery_app.py
│   │   └── main.py
│   ├── tests/test_document_intelligence.py
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── sample_data/
│   └── labeled_dataset.json
├── evaluation/
│   └── run_evaluation.py
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_ER_DIAGRAM.md
│   ├── API_REFERENCE.md
│   ├── AI_PROMPTS_AND_DISCLOSURE.md
│   └── WALKTHROUGH_CHECKLIST.md
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 2. Environment Configuration Guide

Copy `.env.example` to `.env` and configure the following variables as needed:

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GOOGLE_CLOUD_PROJECT=
GOOGLE_CLOUD_LOCATION=us
GOOGLE_DOCUMENT_AI_PROCESSOR_ID=
GOOGLE_APPLICATION_CREDENTIALS=
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
REDIS_URL=redis://127.0.0.1:6379/0
SECRET_KEY=change-this-in-production
FRONTEND_URL=http://localhost:3000
```

- **Missing Credential Behavior**: When `GEMINI_API_KEY` or `GOOGLE_DOCUMENT_AI_PROCESSOR_ID` is not set in `.env`, the `/api/v1/health` endpoint and the **Settings** UI page disclose that live external API credentials are not configured and use the deterministic schema parser and local OCR/vector hashing fallback. After enabling Gemini, restart the frontend and reprocess previously uploaded documents to regenerate their embeddings with the Gemini model.

---

## 3. Startup, Database & Test Commands

### Database Schema Setup
```bash
npx drizzle-kit push
```

### Frontend & Full-Stack Server Startup
```bash
npm install
npm run build
npm run start
```

### Python Backend Startup (FastAPI + Celery)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000 --env-file ..\.env
```

### Automated Test Execution & Reproducible Evaluation Benchmark
```bash
python3 -m unittest discover -s backend/tests -p "test_*.py" -v
python3 evaluation/run_evaluation.py
```

The backend tests include OCR and spreadsheet processor coverage, extraction and
financial-validation cases, FastAPI health/process endpoint checks, and processing
failure scenarios. The benchmark uses the checked-in labeled dataset; its reported
accuracy is a sample-set metric, not a production-wide accuracy guarantee.
