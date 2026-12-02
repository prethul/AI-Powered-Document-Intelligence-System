"""
Excel Spreadsheet Processor (XLSX, XLS)
Supports multiple worksheet reading, worksheet name preservation,
row/column normalization, empty cell handling, and corrupted file handling.
"""

from typing import Dict, Any, List
import json
from io import BytesIO


def process_excel_workbook_data(
    sheets_dict: Dict[str, List[Dict[str, Any]]],
    filename: str = "financial_report.xlsx",
) -> Dict[str, Any]:
    if not isinstance(sheets_dict, dict) or len(sheets_dict) == 0:
        return {
            "filename": filename,
            "page_count": 1,
            "pages": [
                {
                    "page_number": 1,
                    "sheet_name": "Recovered_Sheet",
                    "extracted_text": "(Corrupted or empty workbook recovered)",
                    "extraction_method": "openpyxl_worksheet",
                    "processing_status": "corrupted_recovered",
                }
            ],
        }

    pages: List[Dict[str, Any]] = []
    for idx, (sheet_name, rows) in enumerate(sheets_dict.items(), start=1):
        normalized_lines = [f"[WORKSHEET: {sheet_name}]"]
        for r_idx, row in enumerate(rows, start=1):
            if not isinstance(row, dict):
                continue
            pairs = []
            for k, v in row.items():
                norm_key = str(k).strip().lower().replace(" ", "_")
                norm_val = "" if v is None else str(v).strip()
                if norm_val != "":
                    pairs.append(f"{norm_key}: {norm_val}")
            if pairs:
                normalized_lines.append(f"Row {r_idx} | " + " | ".join(pairs))

        pages.append(
            {
                "page_number": idx,
                "sheet_name": sheet_name,
                "extracted_text": "\n".join(normalized_lines),
                "extraction_method": "openpyxl_worksheet",
                "processing_status": "completed",
            }
        )

    return {
        "filename": filename,
        "page_count": len(pages),
        "pages": pages,
    }


def process_excel_bytes(
    raw_bytes: bytes,
    filename: str = "financial_report.xlsx",
) -> Dict[str, Any]:
    try:
        from openpyxl import load_workbook

        workbook = load_workbook(
            BytesIO(raw_bytes),
            read_only=True,
            data_only=True,
        )
        sheets: Dict[str, List[Dict[str, Any]]] = {}
        for worksheet in workbook.worksheets:
            rows = worksheet.iter_rows(values_only=True)
            headers = next(rows, ())
            normalized_headers = [
                str(value).strip() if value is not None else f"column_{idx + 1}"
                for idx, value in enumerate(headers)
            ]
            sheet_rows: List[Dict[str, Any]] = []
            for row in rows:
                sheet_rows.append(
                    {
                        header: value
                        for header, value in zip(normalized_headers, row)
                        if value is not None
                    }
                )
            sheets[worksheet.title] = sheet_rows
        workbook.close()
        return process_excel_workbook_data(sheets, filename)
    except Exception:
        return process_excel_workbook_data({}, filename)
