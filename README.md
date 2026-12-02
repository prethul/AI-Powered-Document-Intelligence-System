<div align="center">

# 📄 AI-Powered Document Intelligence System

**An enterprise SaaS platform that turns messy business documents into validated, searchable, trustworthy data.**

*OCR • Gemini structured parsing • Deterministic financial validation • Duplicate detection • Cross-document verification • Hybrid semantic search*

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Celery-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)

[Features](#-features) • [Architecture](#-architecture) • [Tech Stack](#-tech-stack) • [Project Structure](#-project-structure) • [Environment](#-environment-configuration) • [Getting Started](#-getting-started) • [Testing](#-testing--evaluation) • [Docs](#-documentation)

</div>

---

## 🎯 Overview

Businesses drown in invoices, scans, and spreadsheets. This platform automates the whole workflow:

1. **Upload** PDFs, images, Excel, or CSV files
2. **Extract** text with OCR and document processors
3. **Parse** invoices into structured JSON with **Gemini**
4. **Validate** every amount with **deterministic `Decimal` arithmetic** (no floating-point surprises)
5. **Detect duplicates** and **cross-verify** PDF invoices against Excel records
6. **Search** everything with **hybrid full-text + vector semantic search**

---

## ✨ Features

| | Feature | What it does |
|---|---|---|
| 📥 | **Multi-format ingestion** | PDF, image, Excel, and CSV processors |
| 🔍 | **OCR extraction** | Local OCR, with optional Google Document AI |
| 🤖 | **Gemini invoice parsing** | Converts raw text into strictly structured invoice data |
| 🧮 | **Financial validation** | Deterministic `Decimal` checks on totals, taxes, and line items |
| ♻️ | **Duplicate detection** | Flags repeated invoices automatically |
| 🔗 | **Cross-verification** | Matches PDF invoices against Excel data and reports mismatches |
| 🧠 | **Hybrid search** | Full-text search combined with vector embeddings |
| 📊 | **Dashboard & analytics** | Summaries, job status, and validation issue tracking |
| 🛡️ | **Graceful fallback** | Works without API keys using a deterministic parser and local OCR/vector hashing |
| 🧪 | **Reproducible evaluation** | Benchmark script run on a checked-in labeled dataset |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U[👤 User] --> F[Next.js Frontend + API Routes]
    F -->|Upload / Query| DB[(PostgreSQL · Drizzle)]
    F -->|Process| B[FastAPI Backend]
    B -->|Enqueue| R[(Redis)]
    R --> W[Celery Worker]
    W --> P[PDF · Image · Excel · CSV Processors]
    P --> G[Gemini Parsing + Embeddings]
    G --> V[Decimal Financial Validator]
    V --> DB
    DB --> S[Hybrid Search · Full-text + Vector]
    S --> F
```

Detailed design lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/DATABASE_ER_DIAGRAM.md`](docs/DATABASE_ER_DIAGRAM.md).

---

## 🧰 Tech Stack

**Frontend / Full-stack** — Next.js (App Router) · React · TypeScript · Drizzle ORM
**Backend** — FastAPI · Python · SQLAlchemy models · Alembic migrations
**Async Jobs** — Celery · Redis
**Database** — PostgreSQL (Supabase)
**AI & OCR** — Gemini (parsing + embeddings) · Google Document AI (optional) · local OCR fallback
**Validation** — Deterministic `Decimal` financial validator
**DevOps** — Docker · Docker Compose

---

## 📁 Project Structure

```
ai-document-intelligence/
├── src/                              # Next.js application
│   ├── app/
│   │   ├── api/
│   │   │   ├── health/route.ts
│   │   │   └── v1/
│   │   │       ├── analytics/
│   │   │       ├── cross-verification/        # + [id]
│   │   │       ├── dashboard/summary/
│   │   │       ├── documents/                 # upload, [id], pages, reprocess, results, status
│   │   │       ├── health/
│   │   │       ├── invoices/                  # [id], line-items
│   │   │       ├── jobs/
│   │   │       ├── search/
│   │   │       └── validation/issues/         # + [id]
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── DocumentDetailsView.tsx
│   │   └── EnterpriseModulesView.tsx
│   ├── db/                           # Drizzle client + schema
│   ├── lib/
│   │   ├── cross-verification.ts
│   │   ├── decimal.ts
│   │   ├── document-processor.ts
│   │   └── pipeline-service.ts
│   └── types/intelligence.ts
│
├── backend/                          # FastAPI + Celery
│   ├── alembic/versions/001_initial_supabase_schema.py
│   ├── app/
│   │   ├── core/config.py
│   │   ├── models/entities.py
│   │   ├── processors/               # pdf, image, excel, csv
│   │   ├── schemas/invoice.py
│   │   ├── services/gemini_service.py
│   │   ├── validators/financial_validator.py
│   │   ├── workers/celery_app.py
│   │   └── main.py
│   ├── tests/test_document_intelligence.py
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
│
├── sample_data/labeled_dataset.json  # Labeled benchmark data
├── evaluation/run_evaluation.py      # Reproducible evaluation
├── docs/                             # Architecture, ER diagram, API reference, AI disclosure
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🔑 Environment Configuration

Copy `.env.example` to `.env` and fill in what you need:

```env
# --- Gemini (AI parsing + embeddings) ---
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001

# --- Google Document AI (optional OCR) ---
GOOGLE_CLOUD_PROJECT=
GOOGLE_CLOUD_LOCATION=us
GOOGLE_DOCUMENT_AI_PROCESSOR_ID=
GOOGLE_APPLICATION_CREDENTIALS=

# --- Supabase ---
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=

# --- Core services ---
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
REDIS_URL=redis://127.0.0.1:6379/0
SECRET_KEY=change-this-in-production
FRONTEND_URL=http://localhost:3000
```

### 🔌 Which keys do you actually need?

| Service | Required? | Used for |
|---|---|---|
| **Gemini API key** | Optional (recommended) | Structured invoice parsing + embeddings |
| **Google Document AI** | Optional | Higher-quality cloud OCR |
| **Supabase** | Depends on your setup | Hosted PostgreSQL / project keys |
| **PostgreSQL** | ✅ Required | Data storage |
| **Redis** | ✅ Required | Celery job queue |

> 🛡️ **Missing credential behavior:** if `GEMINI_API_KEY` or `GOOGLE_DOCUMENT_AI_PROCESSOR_ID` is not set, the `/api/v1/health` endpoint and the Settings page clearly state that live external API credentials are not configured. The system then uses the **deterministic schema parser** and **local OCR / vector hashing fallback**.
>
> After enabling Gemini, **restart the frontend and reprocess previously uploaded documents** to regenerate their embeddings with the Gemini model.

> 🔒 Never commit your real `.env` file.

---

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/prethul/AI-Powered-Document-Intelligence-System.git
cd AI-Powered-Document-Intelligence-System
```

### 2. Configure environment

```bash
cp .env.example .env
# then edit .env with your values
```

### 3. Set up the database schema

```bash
npx drizzle-kit push
```

### 4. Start the frontend / full-stack server

```bash
npm install
npm run build
npm run start
```

### 5. Start the Python backend (FastAPI + Celery)

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000 --env-file ../.env
```

> 💡 On Windows, use `--env-file ..\.env`.

### 6. Open the app

| Service | URL |
|---|---|
| 🖥️ Frontend | http://localhost:3000 |
| ⚡ Backend API | http://localhost:8000 |
| ❤️ Health check | http://localhost:3000/api/v1/health |

---

## 🧪 Testing & Evaluation

### Run automated tests

```bash
python3 -m unittest discover -s backend/tests -p "test_*.py" -v
```

The suite covers:
- OCR and spreadsheet processors
- Extraction and financial-validation cases
- FastAPI health and process endpoint checks
- Processing failure scenarios

### Run the evaluation benchmark

```bash
python3 evaluation/run_evaluation.py
```

The benchmark runs on the checked-in labeled dataset (`sample_data/labeled_dataset.json`).

> ⚠️ Reported accuracy is a **sample-set metric**, not a production-wide accuracy guarantee.

---

## 📚 Documentation

| Document | Description |
|---|---|
| [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System design and data flow |
| [`DATABASE_ER_DIAGRAM.md`](docs/DATABASE_ER_DIAGRAM.md) | Database schema and relationships |
| [`API_REFERENCE.md`](docs/API_REFERENCE.md) | All REST endpoints |
| [`AI_PROMPTS_AND_DISCLOSURE.md`](docs/AI_PROMPTS_AND_DISCLOSURE.md) | Prompts used and AI usage disclosure |
| [`WALKTHROUGH_CHECKLIST.md`](docs/WALKTHROUGH_CHECKLIST.md) | Demo walkthrough checklist |

---

## 👨‍💻 Author

**Dipto Howlader Prethul**
Final-year CSE student • AI/ML Engineering

[![GitHub](https://img.shields.io/badge/GitHub-prethul-181717?style=flat-square&logo=github)](https://github.com/prethul)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Dipto%20Howlader%20Prethul-0A66C2?style=flat-square&logo=linkedin)](https://www.linkedin.com/in/dipto-howlader-prethul-603808333/)

---

<div align="center">

⭐ If you found this project useful, consider giving it a star!

</div>
