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

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.app.main import run_document_pipeline
from backend.app.core.config import settings


def run_benchmark() -> dict:
    dataset_path = os.path.join(
        os.path.dirname(__file__), "..", "sample_data", "labeled_dataset.json"
    )
    with open(dataset_path, "r", encoding="utf-8") as f:
        dataset = json.load(f)

    total_docs = len(dataset)
    succeeded_docs = 0
    failed_docs = 0
    total_fields = 0
    matched_fields = 0
    exact_invoices = 0
    expected_issue_docs = 0
    detected_issue_docs = 0
    durations_ms = []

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
        try:
            res = run_document_pipeline(
                item["raw_text"].encode("utf-8"),
                item["filename"],
                existing_invoices=existing_invoices,
            )
            dt_ms = (time.perf_counter() - t0) * 1000.0
            durations_ms.append(dt_ms)
            succeeded_docs += 1

            inv = res["invoice"]
            existing_invoices.append(inv)
            gt = item["ground_truth"]

            doc_matched = 0
            for fk in eval_fields:
                total_fields += 1
                if inv.get(fk) == gt.get(fk):
                    matched_fields += 1
                    doc_matched += 1

            if doc_matched == len(eval_fields):
                exact_invoices += 1

            if gt["expected_validation_issues"] > 0:
                expected_issue_docs += 1
                if len(res["validation"]["issues"]) > 0:
                    detected_issue_docs += 1
        except Exception:
            failed_docs += 1

    report = {
        "total_documents": total_docs,
        "success_rate_pct": round((succeeded_docs / total_docs) * 100.0, 2),
        "failure_rate_pct": round((failed_docs / total_docs) * 100.0, 2),
        "field_level_accuracy_pct": round((matched_fields / total_fields) * 100.0, 2),
        "invoice_level_accuracy_pct": round((exact_invoices / total_docs) * 100.0, 2),
        "validation_detection_rate_pct": round(
            (detected_issue_docs / max(1, expected_issue_docs)) * 100.0, 2
        ),
        "avg_processing_time_ms": round(sum(durations_ms) / max(1, len(durations_ms)), 3),
        "credentials_disclosure": {
            "openai_live_tested": settings.has_openai,
            "google_document_ai_live_tested": settings.has_google_doc_ai,
            "note": (
                "Evaluated using deterministic schema parser & Decimal validation engine."
                if not settings.has_openai
                else "Evaluated with live OpenAI API key."
            ),
        },
    }
    return report


if __name__ == "__main__":
    results = run_benchmark()
    print(json.dumps(results, indent=2))
