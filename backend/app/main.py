"""
FastAPI Backend Entrypoint (Versioned /api/v1 Endpoints)
Connects PDF/Image/Excel/CSV processors, Gemini structured extraction service,
Exact Decimal Financial Validator, Cross-Verification Engine, and Celery Worker.
"""

from typing import Dict, Any, List
from backend.app.core.config import settings
from backend.app.processors.pdf_processor import process_pdf_in_batches
from backend.app.processors.image_processor import process_image_bytes
from backend.app.processors.excel_processor import process_excel_workbook_data
from backend.app.processors.csv_processor import process_csv_bytes
from backend.app.services.gemini_service import GeminiExtractionService
from backend.app.validators.financial_validator import (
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


def run_document_pipeline(
    file_bytes: bytes,
    filename: str,
    existing_invoices: List[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    ext = filename.rsplit(".", 1)[-1].upper() if "." in filename else "PDF"
    if ext == "CSV":
        csv_res = process_csv_bytes(file_bytes, filename)
        pages = [{"page_number": 1, "extracted_text": csv_res["extracted_text"]}]
    elif ext in {"JPG", "JPEG", "PNG", "TIFF"}:
        img_res = process_image_bytes(file_bytes, filename, settings.has_google_doc_ai)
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
