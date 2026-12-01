"""
CSV Document Processor
Implements encoding detection (UTF-8, UTF-8-SIG, Latin-1), delimiter detection,
header normalization, missing value handling, and structured financial conversion.
"""

import csv
import io
from typing import Dict, Any, List


def detect_encoding(raw_bytes: bytes) -> str:
    if raw_bytes.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    try:
        raw_bytes.decode("utf-8")
        return "utf-8"
    except UnicodeDecodeError:
        return "latin-1"


def detect_delimiter(sample_text: str) -> str:
    first_line = sample_text.splitlines()[0] if sample_text.splitlines() else ""
    candidates = [",", ";", "\t", "|"]
    best = ","
    best_count = -1
    for delim in candidates:
        c = first_line.count(delim)
        if c > best_count:
            best_count = c
            best = delim
    return best


def process_csv_bytes(raw_bytes: bytes, filename: str = "invoices.csv") -> Dict[str, Any]:
    encoding = detect_encoding(raw_bytes)
    text = raw_bytes.decode(encoding, errors="replace").strip()
    if not text:
        return {
            "filename": filename,
            "encoding": encoding,
            "delimiter": ",",
            "rows": [],
            "extracted_text": "",
        }

    delimiter = detect_delimiter(text)
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    all_rows = [r for r in reader if any(cell.strip() for cell in r)]

    if not all_rows:
        return {
            "filename": filename,
            "encoding": encoding,
            "delimiter": delimiter,
            "rows": [],
            "extracted_text": "",
        }

    headers = [h.strip().lower().replace(" ", "_") for h in all_rows[0]]
    structured_rows: List[Dict[str, Any]] = []
    lines = [f"[CSV ENCODING: {encoding} | DELIMITER: '{delimiter}']"]

    for idx, row_vals in enumerate(all_rows[1:], start=1):
        row_dict: Dict[str, Any] = {}
        pair_strs = []
        for col_idx, header in enumerate(headers):
            val = row_vals[col_idx].strip() if col_idx < len(row_vals) else ""
            row_dict[header] = val if val != "" else None
            pair_strs.append(f"{header}: {val}")
        structured_rows.append(row_dict)
        lines.append(f"Row {idx} | " + " | ".join(pair_strs))

    return {
        "filename": filename,
        "encoding": encoding,
        "delimiter": delimiter,
        "headers": headers,
        "rows": structured_rows,
        "extracted_text": text + "\n" + "\n".join(lines),
    }
