"""
FastAPI Backend Entrypoint (Versioned /api/v1 Endpoints)
Connects PDF/Image/Excel/CSV processors, Gemini structured extraction service,
Exact Decimal Financial Validator, Cross-Verification Engine, and Celery Worker.
"""

from typing import Dict, Any, List, Optional
from fastapi import FastAPI, File, HTTPException, UploadFile
from .core.config import settings
from .processors.pdf_processor import process_pdf_in_batches
from .processors.image_processor import process_image_bytes
from .processors.excel_processor import process_excel_bytes
from .processors.csv_processor import process_csv_bytes
from .services.gemini_service import GeminiExtractionService
from .validators.financial_validator import (
    validate_invoice_record,
    cross_verify_documents,
)


def get_system_health() -> Dict[str, Any]:
    return {
        "status": "healthy",
        "version": "1.0.0",
        "gemini_configured": settings.has_gemini,
        "google_document_ai_configured": settings.has_google_doc_ai,
        "supabase_configured": settings.has_supabase,
    }


app = FastAPI(title="AI Document Intelligence API", version="1.0.0")


@app.get("/api/v1/health")
def health_endpoint() -> Dict[str, Any]:
    return get_system_health()


@app.post("/api/v1/documents/process")
async def process_document_endpoint(file: UploadFile = File(...)) -> Dict[str, Any]:
    filename = file.filename or ""
    ext = filename.rsplit(".", 1)[-1].upper() if "." in filename else ""
    allowed_extensions = {
        "PDF",
        "JPG",
        "JPEG",
        "PNG",
        "TIFF",
        "CSV",
        "XLSX",
    }
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file format: {ext or 'unknown'}",
        )

    file_bytes = await file.read(50 * 1024 * 1024 + 1)
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(file_bytes) > 50 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 50 MB")

    return run_document_pipeline(file_bytes, filename)


def run_document_pipeline(
    file_bytes: bytes,
    filename: str,
    existing_invoices: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    ext = filename.rsplit(".", 1)[-1].upper() if "." in filename else "PDF"
    if ext == "CSV":
        csv_res = process_csv_bytes(file_bytes, filename)
        pages = [{"page_number": 1, "extracted_text": csv_res["extracted_text"]}]
    elif ext == "XLSX":
        excel_res = process_excel_bytes(file_bytes, filename)
        pages = excel_res["pages"]
    elif ext in {"JPG", "JPEG", "PNG", "TIFF"}:
        img_res = process_image_bytes(file_bytes, filename)
        pages = img_res["pages"]
    else:
        pdf_res = process_pdf_in_batches(
            file_bytes, filename, batch_size=25, use_google_doc_ai=settings.has_google_doc_ai
        )
        pages = pdf_res["pages"]

    ai_service = GeminiExtractionService(
        api_key=settings.GEMINI_API_KEY, model=settings.GEMINI_MODEL
    )
    extracted = ai_service.extract_structured_invoice(pages)
    invoice_dict = extracted.to_dict()
    validation = validate_invoice_record(
        invoice_dict,
        existing_invoices=existing_invoices or [],
        tolerance_str=settings.ROUNDING_TOLERANCE,
    )

    return {
        "filename": filename,
        "file_type": ext,
        "page_count": len(pages),
        "invoice": invoice_dict,
        "validation": validation,
    }
