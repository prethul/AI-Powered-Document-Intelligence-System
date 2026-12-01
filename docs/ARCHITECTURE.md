# System Architecture & End-to-End Document Processing Flow

## 1. High-Level Architecture Diagram (Mermaid)

```mermaid
flowchart TB
    subgraph Client["Enterprise Next.js Frontend (App Router + TypeScript + Tailwind)"]
        UI_Dash["Dashboard & Analytics"]
        UI_Upload["Batch Upload & Drag-Drop"]
        UI_Lib["Document Library & Queue"]
        UI_Split["Two-Column Inspector & Field Editor"]
        UI_Val["Validation Center & Cross-Verification"]
        UI_Search["Keyword FTS & Semantic Vector Search"]
    end

    subgraph API["REST API Layer (/api/v1/*)"]
        EP_Upload["POST /api/v1/documents/upload"]
        EP_Docs["GET/POST /api/v1/documents/*"]
        EP_Inv["GET/PATCH /api/v1/invoices/*"]
        EP_Val["GET/PATCH /api/v1/validation/issues/*"]
        EP_CV["POST/GET /api/v1/cross-verification"]
        EP_Search["GET /api/v1/search"]
        EP_Health["GET /api/v1/health"]
    end

    subgraph Workers["Background Queue & Modular Document Processors"]
        Redis[("Redis Broker")]
        Celery["Celery Worker Pool (Batch Size: 25 Pages)"]
        PDFProc["PDF Processor (PyMuPDF + Scanned Detection)"]
        DocAI["Google Cloud Document AI / Tesseract OCR"]
        ImgProc["Image Processor (Pillow + Multipage TIFF)"]
        XlsProc["Excel Processor (OpenPyXL / SheetJS Multi-Sheet)"]
        CsvProc["CSV Processor (Encoding & Delimiter Detector)"]
    end

    subgraph Intelligence["AI Extraction & Deterministic Validation"]
        OpenAISvc["OpenAI Structured Outputs (Strict JSON Schema)"]
        EmbedSvc["OpenAI Embeddings (text-embedding-3-small)"]
        DecEngine["ExactDecimal Financial Validation Engine"]
        CrossEngine["Cross-Document Reconciliation Engine"]
    end

    subgraph StorageDB["Supabase PostgreSQL + pgvector + Private Storage"]
        Bucket[("Private Storage Bucket: documents")]
        PG[("PostgreSQL 15+ (RLS + FTS + pgvector)")]
    end

    Client --> API
    EP_Upload --> Bucket
    EP_Upload --> Redis
    Redis --> Celery
    Celery --> PDFProc & ImgProc & XlsProc & CsvProc
    PDFProc --> DocAI
    ImgProc --> DocAI
    PDFProc & ImgProc & XlsProc & CsvProc --> OpenAISvc
    OpenAISvc --> DecEngine
    OpenAISvc --> EmbedSvc
    EP_CV --> CrossEngine
    DecEngine & EmbedSvc & CrossEngine --> PG
```

## 2. End-to-End Document Flow (Upload to Final Database Storage)

1. **Ingestion & Validation**: User uploads one or more files (`PDF`, `JPG`, `JPEG`, `PNG`, `TIFF`, `XLSX`, `XLS`, `CSV`) via `POST /api/v1/documents/upload`. File extension and size (`<= 50 MB`) are validated, and a cryptographic `SHA-256` checksum is computed.
2. **Private Storage Persistence**: Raw binary is stored in the private `documents` storage bucket (`storage_path`), keeping binary blobs out of PostgreSQL tables.
3. **Background Job Creation**: A `documents` record and a `processing_jobs` record (`queued` -> `running`) are created with duplicate job locking and exponential backoff retry rules.
4. **Format-Specific Extraction**:
   - **Digital PDFs**: Extracted page-by-page using PyMuPDF (`pymupdf_direct`) in controlled 25-page batches (supporting ~1,000-page documents without memory exhaustion).
   - **Scanned PDFs & Images**: Sent to Google Cloud Document AI (`google_document_ai`) when configured, with automatic fallback to `tesseract_ocr`.
   - **Excel (`XLSX`/`XLS`)**: All worksheets are parsed, preserving `sheet_name` and normalizing tabular rows.
   - **CSV**: Character encoding (`UTF-8`, `UTF-8-SIG`, `Latin-1`) and delimiter (`,`, `;`, `\t`, `|`) are auto-detected.
5. **AI Structured Extraction**: Extracted page text chunks are sent to the backend OpenAI service using **Structured Outputs** with a strict JSON Schema. Missing values are returned as `null` (never invented).
6. **Deterministic Financial Validation**: The dedicated `ExactDecimal` / `decimal.Decimal` validation engine checks required fields, `subtotal + tax - discount + shipping == total`, `sum(line_items) == subtotal`, duplicate invoices, currency codes, negative amounts, and low-confidence fields.
7. **Database Persistence & Search Indexing**: Records are stored across `document_pages`, `invoices`, `invoice_line_items`, `validation_issues`, and `document_embeddings` (indexed for both PostgreSQL Full-Text Search and vector similarity search).
