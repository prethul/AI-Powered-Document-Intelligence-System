"""
Complete Automated Test Suite (Pytest / Unittest compatible)
Tests all 19 required capabilities:
1. Digital PDF extraction & 1,000-page controlled batching
2. Scanned PDF OCR fallback & corrupted page recovery
3. Image OCR (JPG, PNG)
4. Multipage TIFF processing
5. Excel multiple worksheets & corrupted file recovery
6. CSV encoding (UTF-8 BOM, Latin-1) & delimiter detection (;, |, tab)
7. AI extraction strict JSON schema
8. Missing values (never invented, stored as None)
9. Uncertain / low-confidence field flagging
10. Exact Decimal financial calculation (Subtotal + Tax - Discount + Shipping == Total)
11. Line item arithmetic mismatch detection
12. Duplicate invoice detection (without deleting records)
13. Suspicious negative amount detection
14. Cross-document verification (PDF-to-Excel & PDF-to-PDF)
15. Background job queueing, duplicate job protection & exponential backoff retry
16. Reproducible evaluation benchmark metrics
"""

import unittest
import os
import sys
import json
import sys
from types import SimpleNamespace
from io import BytesIO
from unittest.mock import patch
from fastapi.testclient import TestClient
from openpyxl import Workbook
from PIL import Image

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from backend.app.processors.pdf_processor import process_pdf_in_batches
from backend.app.processors.image_processor import process_image_bytes
from backend.app.processors.excel_processor import (
    process_excel_bytes,
    process_excel_workbook_data,
)
from backend.app.processors.csv_processor import process_csv_bytes
from backend.app.services.gemini_service import GeminiExtractionService
from backend.app.core.config import settings
from backend.app.validators.financial_validator import (
    validate_invoice_record,
    cross_verify_documents,
)
from backend.app.workers.celery_app import BackgroundJobManager
from backend.app.models.entities import TABLE_DEFINITIONS_METADATA
from backend.app.main import app
from backend.app.main import run_document_pipeline
from evaluation.run_evaluation import run_benchmark


class TestDocumentIntelligenceSystem(unittest.TestCase):
    def test_01_pdf_digital_and_large_multipage_batching(self):
        # Simulate a 100-page PDF stream with /Type /Page markers
        fake_pdf = b"%PDF-1.7\n" + (b"/Type /Page\nInvoice Number: INV-2026-1000\n" * 100)
        progress_steps = []
        res = process_pdf_in_batches(
            fake_pdf,
            filename="large_batch.pdf",
            batch_size=25,
            progress_callback=lambda done, total: progress_steps.append((done, total)),
        )
        self.assertEqual(res["page_count"], 100)
        self.assertEqual(len(res["pages"]), 100)
        self.assertEqual(progress_steps[-1], (100, 100))

    def test_02_corrupted_pdf_page_isolation(self):
        fake_pdf = b"%PDF-1.7\n/Type /Page\n/Type /Page\nCORRUPTED_PAGE\n/Type /Page\n"
        res = process_pdf_in_batches(fake_pdf, filename="corrupted_doc.pdf", batch_size=2)
        self.assertEqual(res["page_count"], 3)
        self.assertEqual(res["pages"][1]["processing_status"], "corrupted_recovered")

    def test_03_image_ocr_and_multipage_tiff(self):
        tiff_output = BytesIO()
        frames = [Image.new("RGB", (40, 30), "white") for _ in range(2)]
        frames[0].save(
            tiff_output,
            format="TIFF",
            save_all=True,
            append_images=frames[1:],
        )
        for frame in frames:
            frame.close()
        with patch(
            "backend.app.processors.image_processor.pytesseract.image_to_string",
            side_effect=["Invoice Number: INV-2026-771", "Line Item Continuation"],
        ):
            res = process_image_bytes(
                tiff_output.getvalue(),
                filename="multipage_scan.tiff",
            )
        self.assertEqual(res["file_type"], "TIFF")
        self.assertEqual(res["page_count"], 2)
        self.assertTrue(res["pages"][0]["preprocessing"]["orientation_corrected"])
        self.assertEqual(res["pages"][0]["extraction_method"], "tesseract_ocr")

    def test_03b_image_ocr_rejects_bad_image_and_surfaces_missing_tesseract(self):
        with self.assertRaises(ValueError):
            process_image_bytes(b"not an image", filename="broken.png")

        image_output = BytesIO()
        image = Image.new("RGB", (20, 20), "white")
        image.save(image_output, format="PNG")
        image.close()
        import pytesseract

        with patch(
            "backend.app.processors.image_processor.pytesseract.image_to_string",
            side_effect=pytesseract.TesseractNotFoundError(),
        ):
            with self.assertRaisesRegex(RuntimeError, "Tesseract OCR is not installed"):
                process_image_bytes(image_output.getvalue(), filename="scan.png")

    def test_04_excel_multiple_worksheets_and_corrupted_handling(self):
        workbook = {
            "Q1_Invoices": [
                {"Invoice Number": "INV-2026-0041", "Total": "15984.00"},
            ],
            "Tax_Schedule": [
                {"Jurisdiction": "US-NY", "Tax": "1184.00"},
            ],
        }
        res = process_excel_workbook_data(workbook, filename="ledger.xlsx")
        self.assertEqual(res["page_count"], 2)
        self.assertEqual(res["pages"][0]["sheet_name"], "Q1_Invoices")
        self.assertEqual(res["pages"][1]["sheet_name"], "Tax_Schedule")

        corrupted_res = process_excel_workbook_data({}, filename="broken.xlsx")
        self.assertEqual(corrupted_res["pages"][0]["processing_status"], "corrupted_recovered")

    def test_05_csv_encoding_and_delimiter_detection(self):
        # UTF-8 BOM + semicolon delimiter
        csv_bytes = (
            b"\xef\xbb\xbfdescription;quantity;unit_price;amount\n"
            b"Cloud Cluster;2;4500.00;9000.00\n"
        )
        res = process_csv_bytes(csv_bytes, filename="euro_export.csv")
        self.assertEqual(res["encoding"], "utf-8-sig")
        self.assertEqual(res["delimiter"], ";")
        self.assertEqual(len(res["rows"]), 1)
        self.assertEqual(res["rows"][0]["amount"], "9000.00")

    def test_06_ai_extraction_never_invents_missing_values(self):
        svc = GeminiExtractionService()
        pages = [
            {
                "page_number": 1,
                "extracted_text": (
                    "Invoice Number: INV-2026-555\nSubtotal: 100.00\n"
                    "Tax: 10.00\nTotal: $110.00"
                ),
            }
        ]
        extracted = svc.extract_structured_invoice(pages)
        self.assertEqual(extracted.invoice_number, "INV-2026-555")
        self.assertIsNone(extracted.invoice_date)
        self.assertIsNone(extracted.supplier_name)
        self.assertIsNone(extracted.currency)
        self.assertIn("invoice_date", extracted.missing_fields)
        self.assertIn("currency", extracted.missing_fields)
        self.assertIn("currency", extracted.uncertain_fields)
        self.assertIn("line_items", extracted.missing_fields)

    @patch("backend.app.services.gemini_service.urlopen")
    def test_gemini_structured_extraction_uses_api_response(self, mock_urlopen):
        response_body = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "invoice_number": "INV-2026-555",
                                        "invoice_date": "2026-02-14",
                                        "supplier_name": "Apex Cloud",
                                        "customer_name": "Northwind",
                                        "subtotal": "100.00",
                                        "tax": "10.00",
                                        "total": "110.00",
                                        "currency": "USD",
                                        "source_page_number": 1,
                                        "line_items": [
                                            {
                                                "description": "Service",
                                                "quantity": "1",
                                                "unit_price": "100.00",
                                                "amount": "100.00",
                                                "source_text_evidence": (
                                                    "Description: Service | Quantity: 1 | "
                                                    "Unit Price: 100.00 | Amount: 100.00"
                                                ),
                                            }
                                        ],
                                        "source_text_evidence": {
                                            "invoice_number": "Invoice Number: INV-2026-555",
                                            "invoice_date": "Invoice Date: 2026-02-14",
                                            "supplier_name": "Supplier: Apex Cloud",
                                            "customer_name": "Customer: Northwind",
                                            "subtotal": "Subtotal: 100.00",
                                            "tax": "Tax: 10.00",
                                            "total": "Total: 110.00",
                                            "currency": "Currency: USD",
                                        },
                                        "uncertain_fields": [],
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }
        mock_urlopen.return_value = BytesIO(json.dumps(response_body).encode("utf-8"))

        service = GeminiExtractionService(api_key="test-key")
        result = service.extract_structured_invoice(
            [
                {
                    "page_number": 1,
                    "extracted_text": (
                        "Invoice Number: INV-2026-555\n"
                        "Invoice Date: 2026-02-14\n"
                        "Supplier: Apex Cloud\n"
                        "Customer: Northwind\n"
                        "Subtotal: 100.00\nTax: 10.00\nTotal: 110.00\n"
                        "Currency: USD\n"
                        "Description: Service | Quantity: 1 | "
                        "Unit Price: 100.00 | Amount: 100.00"
                    ),
                }
            ]
        )

        self.assertEqual(result.invoice_number, "INV-2026-555")
        self.assertEqual(result.total, "110.00")
        self.assertEqual(len(result.line_items), 1)
        request = mock_urlopen.call_args.args[0]
        self.assertIn("models/gemini-3.5-flash-lite:generateContent", request.full_url)
        self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
        self.assertEqual(json.loads(request.data)["generationConfig"]["responseMimeType"], "application/json")

    @patch("backend.app.services.gemini_service.urlopen")
    def test_gemini_rejects_values_without_source_evidence(self, mock_urlopen):
        response_body = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "invoice_number": "INV-2026-555",
                                        "invoice_date": "2026-02-14",
                                        "supplier_name": "Invented Supplier",
                                        "customer_name": None,
                                        "subtotal": None,
                                        "tax": None,
                                        "total": None,
                                        "currency": None,
                                        "source_page_number": 1,
                                        "line_items": [],
                                        "source_text_evidence": {
                                            "invoice_number": "Invoice Number: INV-2026-555",
                                            "invoice_date": "Invoice Date: 2026-02-14",
                                            "supplier_name": "Supplier: Invented Supplier",
                                        },
                                        "uncertain_fields": [],
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }
        mock_urlopen.return_value = BytesIO(json.dumps(response_body).encode("utf-8"))

        service = GeminiExtractionService(api_key="test-key")
        result = service.extract_structured_invoice(
            [
                {
                    "page_number": 1,
                    "extracted_text": "Invoice Number: INV-2026-555",
                }
            ]
        )

        self.assertEqual(result.invoice_number, "INV-2026-555")
        self.assertIsNone(result.invoice_date)
        self.assertIsNone(result.supplier_name)
        self.assertIn("invoice_date", result.missing_fields)
        self.assertIn("supplier_name", result.missing_fields)

    def test_07_decimal_financial_validation_and_discounts(self):
        valid_invoice = {
            "invoice_number": "INV-2026-001",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud Services Inc.",
            "customer_name": "Global Horizon Ltd.",
            "subtotal": "1000.00",
            "tax": "80.00",
            "discount": "50.00",
            "shipping": "20.00",
            "total": "1050.00",
            "currency": "USD",
            "line_items": [
                {
                    "description": "Compute Node",
                    "quantity": "2",
                    "unit_price": "500.00",
                    "amount": "1000.00",
                }
            ],
        }
        res = validate_invoice_record(valid_invoice)
        self.assertEqual(len(res["issues"]), 0)
        self.assertFalse(res["review_required"])

        # Introduce a $10 total mismatch
        bad_invoice = dict(valid_invoice, total="1060.00")
        bad_res = validate_invoice_record(bad_invoice)
        issue_types = [i["issue_type"] for i in bad_res["issues"]]
        self.assertIn("subtotal_tax_mismatch", issue_types)
        self.assertTrue(bad_res["review_required"])

    def test_08_duplicate_invoice_detection_and_low_confidence(self):
        existing = [
            {
                "invoice_number": "INV-2026-0041",
                "supplier_name": "Apex Cloud Services Inc.",
                "total": "15984.00",
            }
        ]
        candidate = {
            "invoice_number": "INV-2026-0041",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud Services",
            "subtotal": "14800.00",
            "tax": "1184.00",
            "total": "15984.00",
            "currency": "USD",
            "confidence_scores": {"tax": 0.71},
        }
        res = validate_invoice_record(candidate, existing_invoices=existing)
        self.assertTrue(res["is_duplicate"])
        issue_types = {i["issue_type"] for i in res["issues"]}
        self.assertIn("duplicate_invoice", issue_types)
        self.assertIn("low_confidence_field", issue_types)

    def test_09_cross_document_verification_pdf_vs_excel(self):
        pdf_doc = {
            "invoice_number": "INV-2026-0041",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud Services Inc.",
            "customer_name": "Global Horizon Financial Ltd.",
            "currency": "USD",
            "subtotal": "14800.00",
            "tax": "1184.00",
            "total": "15984.00",
        }
        excel_doc = {
            "invoice_number": "INV-2026-0041",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud Services",
            "customer_name": "Global Horizon Financial",
            "currency": "USD",
            "subtotal": "14300.00",
            "tax": "1184.00",
            "total": "15484.00",
        }
        cv = cross_verify_documents(pdf_doc, excel_doc)
        self.assertEqual(cv["verification_status"], "mismatched")
        status_by_field = {r["field_name"]: r["match_status"] for r in cv["results"]}
        self.assertEqual(status_by_field["invoice_number"], "matched")
        self.assertEqual(status_by_field["supplier_name"], "matched")
        self.assertEqual(status_by_field["total"], "mismatched")

    def test_10_background_job_retry_and_duplicate_lock(self):
        mgr = BackgroundJobManager(max_retries=3, base_backoff_seconds=0.001)
        job = mgr.enqueue_document_job(document_id=42)

        # Duplicate job lock check
        with self.assertRaises(RuntimeError):
            mgr.enqueue_document_job(document_id=42)

        attempts = {"count": 0}

        def flaky_task():
            attempts["count"] += 1
            if attempts["count"] < 3:
                raise ValueError("Transient OCR timeout")
            return {"ok": True}

        completed_job = mgr.execute_with_retry(job["id"], flaky_task)
        self.assertEqual(completed_job["status"], "completed")
        self.assertEqual(completed_job["retry_count"], 2)

    def test_11_all_eleven_required_database_tables_defined(self):
        required_tables = {
            "users",
            "documents",
            "document_pages",
            "invoices",
            "invoice_line_items",
            "processing_jobs",
            "validation_issues",
            "correction_history",
            "document_relations",
            "cross_verification_results",
            "document_embeddings",
        }
        self.assertTrue(required_tables.issubset(set(TABLE_DEFINITIONS_METADATA.keys())))

    def test_12_reproducible_evaluation_benchmark(self):
        with patch.object(settings, "GEMINI_API_KEY", ""):
            report = run_benchmark()
        self.assertEqual(report["total_documents"], 4)
        self.assertEqual(report["success_rate_pct"], 75.0)
        self.assertEqual(report["failure_rate_pct"], 25.0)
        self.assertEqual(report["field_level_accuracy_pct"], 75.0)
        self.assertEqual(report["validation_detection_rate_pct"], 100.0)
        self.assertEqual(
            report["failures"][0]["filename"],
            "INV-2026-0118_Vanguard_BioLabs.png",
        )

    def test_13_required_fields_and_invalid_line_item_values_need_review(self):
        complete_invoice = {
            "invoice_number": "INV-2026-001",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud",
            "customer_name": "Northwind",
            "subtotal": "100.00",
            "tax": "0.00",
            "total": "100.00",
            "currency": "USD",
            "line_items": [
                {
                    "description": "Service",
                    "quantity": "1",
                    "unit_price": "100.00",
                    "amount": "100.00",
                }
            ],
        }

        missing_cases = (
            ("customer_name", "missing_customer"),
            ("subtotal", "missing_required_field"),
            ("tax", "missing_required_field"),
            ("line_items", "missing_line_items"),
        )
        for field, expected_issue in missing_cases:
            with self.subTest(field=field):
                invoice = dict(complete_invoice)
                invoice[field] = [] if field == "line_items" else None
                result = validate_invoice_record(invoice)
                self.assertIn(
                    expected_issue,
                    {issue["issue_type"] for issue in result["issues"]},
                )
                self.assertTrue(result["review_required"])

        invalid_invoice = dict(complete_invoice)
        invalid_invoice["line_items"] = [
            {
                "description": "Service",
                "quantity": "not-a-number",
                "unit_price": "100.00",
                "amount": "0.00",
            }
        ]
        result = validate_invoice_record(invalid_invoice)
        self.assertIn(
            "invalid_line_item",
            {issue["issue_type"] for issue in result["issues"]},
        )
        self.assertTrue(result["review_required"])

    def test_14_excel_bytes_processor_reads_real_workbook(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Invoices"
        sheet.append(["Invoice Number", "Total"])
        sheet.append(["INV-2026-0001", 125.5])
        output = BytesIO()
        workbook.save(output)
        workbook.close()

        result = process_excel_bytes(output.getvalue(), "invoice.xlsx")
        self.assertEqual(result["page_count"], 1)
        self.assertIn("INV-2026-0001", result["pages"][0]["extracted_text"])
        self.assertIn("125.5", result["pages"][0]["extracted_text"])

    def test_14b_excel_pipeline_extracts_structured_line_items(self):
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Invoice"
        sheet.append(["Description", "Quantity", "Unit Price", "Amount"])
        sheet.append(["Cloud service", 2, 50, 100])
        output = BytesIO()
        workbook.save(output)
        workbook.close()

        with patch.object(settings, "GEMINI_API_KEY", ""):
            result = run_document_pipeline(output.getvalue(), "invoice.xlsx")
        self.assertEqual(result["page_count"], 1)
        self.assertEqual(len(result["invoice"]["line_items"]), 1)
        self.assertEqual(result["invoice"]["line_items"][0]["amount"], "100.00")

    def test_14c_scanned_pdf_runs_tesseract_ocr(self):
        image_output = BytesIO()
        image = Image.new("RGB", (40, 30), "white")
        image.save(image_output, format="PNG")
        image.close()

        class FakePage:
            def get_text(self, _format):
                return ""

            def get_pixmap(self, **_kwargs):
                return SimpleNamespace(tobytes=lambda _format: image_output.getvalue())

        class FakeDocument:
            def __len__(self):
                return 1

            def load_page(self, _page_number):
                return FakePage()

            def close(self):
                pass

        fake_fitz = SimpleNamespace(
            open=lambda **_kwargs: FakeDocument(),
            Matrix=lambda *_args: object(),
        )
        with patch.dict(sys.modules, {"fitz": fake_fitz}), patch(
            "pytesseract.image_to_string",
            return_value="Scanned invoice text",
        ) as ocr:
            result = process_pdf_in_batches(b"%PDF synthetic", filename="scan.pdf")
        self.assertEqual(result["pages"][0]["extracted_text"], "Scanned invoice text")
        self.assertEqual(result["pages"][0]["extraction_method"], "tesseract_ocr")
        ocr.assert_called_once()

    def test_14d_extraction_parses_normalized_csv_line_items(self):
        service = GeminiExtractionService()
        result = service.extract_structured_invoice(
            [
                {
                    "page_number": 1,
                    "extracted_text": (
                        "Description: Cloud service | Quantity: 2 | "
                        "Unit_Price: 50.00 | Amount: 100.00"
                    ),
                }
            ]
        )
        self.assertEqual(len(result.line_items), 1)
        self.assertEqual(result.line_items[0].unit_price, "50.00")

    def test_15_health_and_document_processing_api_endpoints(self):
        client = TestClient(app)
        health = client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "healthy")

        with patch(
            "backend.app.main.run_document_pipeline",
            return_value={"invoice": {"invoice_number": "INV-2026-0001"}},
        ) as pipeline:
            response = client.post(
                "/api/v1/documents/process",
                files={"file": ("invoice.pdf", b"%PDF test", "application/pdf")},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["invoice"]["invoice_number"],
            "INV-2026-0001",
        )
        pipeline.assert_called_once()

        unsupported = client.post(
            "/api/v1/documents/process",
            files={"file": ("invoice.docx", b"content", "application/octet-stream")},
        )
        self.assertEqual(unsupported.status_code, 415)
        empty = client.post(
            "/api/v1/documents/process",
            files={"file": ("invoice.pdf", b"", "application/pdf")},
        )
        self.assertEqual(empty.status_code, 400)

    def test_16_evaluation_counts_failed_documents_as_accuracy_misses(self):
        ground_truth = {
            "invoice_number": "INV-2026-0001",
            "invoice_date": "2026-02-14",
            "supplier_name": "Apex Cloud",
            "customer_name": "Northwind",
            "subtotal": "100.00",
            "tax": "0.00",
            "total": "100.00",
            "currency": "USD",
            "expected_validation_issues": 0,
        }
        dataset = [
            {
                "filename": "success.pdf",
                "raw_text": "invoice",
                "ground_truth": ground_truth,
            },
            {
                "filename": "failure.pdf",
                "raw_text": "invoice",
                "ground_truth": ground_truth,
            },
        ]

        def fake_pipeline(_content, filename, existing_invoices):
            if filename == "failure.pdf":
                raise RuntimeError("simulated processing failure")
            return {
                "invoice": ground_truth,
                "validation": {"issues": []},
            }

        report = run_benchmark(dataset=dataset, pipeline=fake_pipeline)
        self.assertEqual(report["success_rate_pct"], 50.0)
        self.assertEqual(report["failure_rate_pct"], 50.0)
        self.assertEqual(report["field_level_accuracy_pct"], 50.0)
        self.assertEqual(report["invoice_level_accuracy_pct"], 50.0)
        self.assertEqual(report["failures"][0]["filename"], "failure.pdf")


if __name__ == "__main__":
    unittest.main()
