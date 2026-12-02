#!/usr/bin/env python3
"""
Reproducible Evaluation Benchmark Script
Evaluates the Document Intelligence extraction and validation engines against
`sample_data/labeled_dataset.json` and outputs real, non-fabricated metrics:
- Field-level extraction accuracy
- Invoice-level exact match accuracy
- Average processing time (ms)
- Processing success & failure rate
- Validation detection rate
"""

import json
import os
import sys
import time
from typing import Any, Callable, Dict, List, Optional

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.app.main import run_document_pipeline
from backend.app.core.config import settings


def run_benchmark(
    dataset: Optional[List[Dict[str, Any]]] = None,
    pipeline: Optional[Callable[..., Dict[str, Any]]] = None,
) -> dict:
    if dataset is None:
        dataset_path = os.path.join(
            os.path.dirname(__file__), "..", "sample_data", "labeled_dataset.json"
        )
        with open(dataset_path, "r", encoding="utf-8") as f:
            dataset = json.load(f)
    runner = pipeline or run_document_pipeline

    total_docs = len(dataset)
    succeeded_docs = 0
    failed_docs = 0
    total_fields = 0
    matched_fields = 0
    exact_invoices = 0
    expected_issue_docs = 0
    detected_issue_docs = 0
    durations_ms = []
    failures = []

    eval_fields = [
        "invoice_number",
        "invoice_date",
        "supplier_name",
        "customer_name",
        "subtotal",
        "tax",
        "total",
        "currency",
    ]

    existing_invoices = []

    for item in dataset:
        t0 = time.perf_counter()
        gt = item["ground_truth"]
        total_fields += len(eval_fields)
        if gt["expected_validation_issues"] > 0:
            expected_issue_docs += 1
        try:
            res = runner(
                item["raw_text"].encode("utf-8"),
                item["filename"],
                existing_invoices=existing_invoices,
            )
            succeeded_docs += 1

            inv = res["invoice"]
            existing_invoices.append(inv)

            doc_matched = 0
            for fk in eval_fields:
                if inv.get(fk) == gt.get(fk):
                    matched_fields += 1
                    doc_matched += 1

            if doc_matched == len(eval_fields):
                exact_invoices += 1

            if (
                gt["expected_validation_issues"] > 0
                and len(res["validation"]["issues"]) > 0
            ):
                detected_issue_docs += 1
        except Exception as exc:
            failed_docs += 1
            failures.append(
                {
                    "filename": item.get("filename", "unknown"),
                    "error": str(exc),
                }
            )
        finally:
            durations_ms.append((time.perf_counter() - t0) * 1000.0)

    report = {
        "total_documents": total_docs,
        "success_rate_pct": round((succeeded_docs / max(1, total_docs)) * 100.0, 2),
        "failure_rate_pct": round((failed_docs / max(1, total_docs)) * 100.0, 2),
        "field_level_accuracy_pct": round((matched_fields / max(1, total_fields)) * 100.0, 2),
        "invoice_level_accuracy_pct": round((exact_invoices / max(1, total_docs)) * 100.0, 2),
        "validation_detection_rate_pct": round(
            (detected_issue_docs / max(1, expected_issue_docs)) * 100.0, 2
        ),
        "avg_processing_time_ms": round(sum(durations_ms) / max(1, len(durations_ms)), 3),
        "failures": failures,
        "credentials_disclosure": {
            "gemini_live_tested": settings.has_gemini,
            "google_document_ai_live_tested": settings.has_google_doc_ai,
            "note": (
                "Evaluated using deterministic schema parser & Decimal validation engine."
                if not settings.has_gemini
                else "Evaluated with live Gemini API key."
            ),
        },
    }
    return report


if __name__ == "__main__":
    results = run_benchmark()
    print(json.dumps(results, indent=2))
