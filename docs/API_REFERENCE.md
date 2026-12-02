# REST API Documentation (`/api/v1`)

## Standalone Python Processing Service (port 8000)
- **`GET /api/v1/health`**: Reports backend and external-service configuration.
- **`POST /api/v1/documents/process`**: Accepts one multipart `file` upload (PDF, JPG/JPEG, PNG, TIFF, CSV, or XLSX) and returns extracted invoice data plus validation issues. This endpoint is stateless; the Next.js upload endpoint is responsible for PostgreSQL persistence.

## 1. Documents Endpoints
- **`POST /api/v1/documents/upload`**: Upload single or batch files (`PDF`, `JPG`, `JPEG`, `PNG`, `TIFF`, `XLSX`, `XLS`, `CSV`). Computes SHA-256, stores in `documents` bucket, runs extraction & Decimal validation, and returns document + job records.
- **`GET /api/v1/documents`**: Paginated, sortable, filterable document list (`?search=`, `&file_type=`, `&processing_status=`, `&validation_status=`, `&sort_by=`, `&page=`, `&limit=`).
- **`GET /api/v1/documents/{id}`**: Full document details, pages, invoice, line items, validation issues, and correction history.
- **`GET /api/v1/documents/{id}/status`**: Background job status, progress percentage, and batch info.
- **`GET /api/v1/documents/{id}/results`**: Extracted structured invoice JSON, line items, confidence data, and validation issues.
- **`GET /api/v1/documents/{id}/pages`**: Page-by-page extracted text and OCR engine metadata.
- **`POST /api/v1/documents/{id}/reprocess`**: Re-runs extraction and deterministic financial validation.

## 2. Invoices Endpoints
- **`GET /api/v1/invoices`**: List extracted invoices (`?search=`, `&review_status=`, `&currency=`).
- **`GET /api/v1/invoices/{id}`**: Retrieve a single invoice with line items and correction history.
- **`PATCH /api/v1/invoices/{id}`**: Save manual auditor corrections, record immutable `correction_history` rows (`previous_value`, `corrected_value`, `corrected_by`, `corrected_at`), and re-run `ExactDecimal` validation.
- **`GET /api/v1/invoices/{id}/line-items`**: Retrieve itemized rows for an invoice.

## 3. Validation Endpoints
- **`GET /api/v1/validation/issues`**: Query validation issues (`?severity=`, `&issue_type=`, `&resolution_status=`).
- **`PATCH /api/v1/validation/issues/{id}`**: Resolve or ignore an issue, optionally applying the expected Decimal value directly to the invoice record.

## 4. Search Endpoints
- **`GET /api/v1/search`**: Supports `mode=keyword` (PostgreSQL Full-Text Search `to_tsvector`), `mode=semantic` (Gemini Embeddings + vector cosine similarity), and `mode=hybrid`, plus structured filters (`invoice_number`, `supplier`, `customer`, `min_amount`, `max_amount`, `currency`, `date_from`, `date_to`). Semantic responses report `semantic_search_status`; reprocess documents after changing embedding provider/model so stored vectors match query vectors.

## 5. Cross-Verification Endpoints
- **`POST /api/v1/cross-verification`**: Compare `source_document_id` and `target_document_id` across all invoice header fields and line items (`matched`, `mismatched`, `missing_in_source`, `missing_in_target`, `needs_review`).
- **`GET /api/v1/cross-verification`**: List saved cross-verification runs.
- **`GET /api/v1/cross-verification/{id}`**: Retrieve field-by-field comparison results for a specific run.

## 6. Analytics, Dashboard & System Health
- **`GET /api/v1/dashboard/summary`**: Real PostgreSQL KPI metrics, charts, recent uploads, recent jobs, and latest validation issues.
- **`GET /api/v1/analytics`**: Real calculated accuracy, duration, and validation detection metrics (`?format=csv` exports CSV report).
- **`GET /api/v1/health`**: Database connectivity and external API credential configuration status.
