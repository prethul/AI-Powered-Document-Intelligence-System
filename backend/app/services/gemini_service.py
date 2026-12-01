"""
Gemini structured invoice extraction service
- Uses JSON responses constrained by a response schema
- Never invents missing invoice information (uses None/null)
- Never assumes currency or guesses dates
- Splits long multipage documents into chunks preserving page references
"""

import json
import re
from dataclasses import replace
from typing import List, Dict, Any, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from backend.app.schemas.invoice import (
    ExtractedInvoiceSchema,
    LineItemSchema,
    GEMINI_INVOICE_RESPONSE_SCHEMA,
)
from backend.app.validators.financial_validator import parse_decimal


def _normalize_evidence_text(value: str) -> str:
    return " ".join(value.casefold().split())


def _evidence_quote_exists(quote: Any, source_text: str) -> bool:
    return (
        isinstance(quote, str)
        and bool(quote.strip())
        and _normalize_evidence_text(quote) in _normalize_evidence_text(source_text)
    )


def _amount_appears_in_evidence(value: str, evidence: str) -> bool:
    target = parse_decimal(value)
    if target is None:
        return False
    for candidate in re.findall(r"-?\d[\d,]*(?:\.\d+)?", evidence):
        if parse_decimal(candidate) == target:
            return True
    return False


def _evidence_supports_value(
    field_name: str, value: str, quote: Any, source_text: str
) -> bool:
    if not _evidence_quote_exists(quote, source_text):
        return False
    if field_name in {"subtotal", "tax", "total"}:
        return _amount_appears_in_evidence(value, quote)
    return _normalize_evidence_text(value) in _normalize_evidence_text(quote)


class GeminiExtractionService:
    def __init__(
        self, api_key: Optional[str] = None, model: str = "gemini-3.5-flash-lite"
    ):
        self.api_key = api_key or ""
        self.model = model

    def chunk_pages(
        self, pages: List[Dict[str, Any]], max_chars_per_chunk: int = 4000
    ) -> List[Dict[str, Any]]:
        chunks: List[Dict[str, Any]] = []
        current_text = ""
        start_page = 1

        for page in pages:
            p_num = page.get("page_number", 1)
            p_text = f"--- PAGE {p_num} ---\n{page.get('extracted_text', '')}\n"
            if len(current_text) + len(p_text) > max_chars_per_chunk and current_text:
                chunks.append({"start_page": start_page, "text": current_text})
                current_text = p_text
                start_page = p_num
            else:
                if not current_text:
                    start_page = p_num
                current_text += p_text

        if current_text:
            chunks.append({"start_page": start_page, "text": current_text})
        return chunks

    def extract_structured_invoice(
        self, pages: List[Dict[str, Any]]
    ) -> ExtractedInvoiceSchema:
        full_text = "\n".join(p.get("extracted_text", "") for p in pages)
        evidence: Dict[str, str] = {}
        conf: Dict[str, float] = {}

        # Invoice number
        inv_match = re.search(
            r"(?:invoice\s*(?:no|number|#|id)|invoice_number)\s*[:#=-]?\s*([A-Z0-9][A-Z0-9-]{2,28})",
            full_text,
            re.IGNORECASE,
        )
        invoice_number = inv_match.group(1).strip() if inv_match else None
        if inv_match:
            evidence["invoice_number"] = inv_match.group(0).strip()
            conf["invoice_number"] = 0.97

        # Invoice date (never guessed!)
        date_match = re.search(
            r"(?:invoice\s*date|date\s*issued|issue\s*date|invoice_date)\s*[:=-]?\s*(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})",
            full_text,
            re.IGNORECASE,
        )
        invoice_date = date_match.group(1).strip() if date_match else None
        if date_match:
            evidence["invoice_date"] = date_match.group(0).strip()
            conf["invoice_date"] = 0.96

        # Supplier name
        sup_match = re.search(
            r"(?:supplier\s*name|supplier|vendor)\s*[:=-]\s*([^\n|]{2,70})",
            full_text,
            re.IGNORECASE,
        )
        supplier_name = sup_match.group(1).strip() if sup_match else None
        if sup_match:
            evidence["supplier_name"] = sup_match.group(0).strip()
            conf["supplier_name"] = 0.95

        # Customer name
        cust_match = re.search(
            r"(?:customer\s*name|customer|bill\s*to)\s*[:=-]\s*([^\n|]{2,70})",
            full_text,
            re.IGNORECASE,
        )
        customer_name = cust_match.group(1).strip() if cust_match else None
        if cust_match:
            evidence["customer_name"] = cust_match.group(0).strip()
            conf["customer_name"] = 0.94

        # Currency (Never assumed!)
        curr_match = re.search(
            r"(?:currency)\s*[:=-]?\s*\b(USD|EUR|GBP|CAD|AUD|JPY|CHF|INR|SGD)\b",
            full_text,
            re.IGNORECASE,
        )
        currency = curr_match.group(1).upper() if curr_match else None
        if curr_match:
            evidence["currency"] = curr_match.group(0).strip()
            conf["currency"] = 0.98
        elif re.search(r"[$€£]", full_text):
            conf["currency"] = 0.6

        def find_amount(label_pattern: str, key: str) -> Optional[str]:
            m = re.search(
                rf"\b(?:{label_pattern})\s*[:=-]\s*[$€£]?\s*(-?\d[\d,]*\.?\d*)",
                full_text,
                re.IGNORECASE,
            )
            if m:
                dec = parse_decimal(m.group(1))
                if dec is not None:
                    evidence[key] = m.group(0).strip()
                    conf[key] = 0.96
                    return str(dec)
            return None

        subtotal = find_amount(r"subtotal|sub-total", "subtotal")
        tax = find_amount(r"tax(?:\s*\(\d+%?\))?|vat", "tax")
        total = find_amount(r"total\s*due|grand\s*total|total", "total")

        line_items: List[LineItemSchema] = []
        for line in full_text.splitlines():
            d_m = re.search(r"description\s*:\s*([^|]+)", line, re.IGNORECASE)
            q_m = re.search(r"quantity\s*:\s*(-?\d[\d,]*\.?\d*)", line, re.IGNORECASE)
            u_m = re.search(r"unit\s*price\s*:\s*(-?\d[\d,]*\.?\d*)", line, re.IGNORECASE)
            a_m = re.search(r"amount\s*:\s*(-?\d[\d,]*\.?\d*)", line, re.IGNORECASE)
            if d_m and q_m and u_m and a_m:
                line_items.append(
                    LineItemSchema(
                        description=d_m.group(1).strip(),
                        quantity=str(parse_decimal(q_m.group(1))),
                        unit_price=str(parse_decimal(u_m.group(1))),
                        amount=str(parse_decimal(a_m.group(1))),
                        source_page=1,
                        confidence=0.97,
                    )
                )

        required_fields = {
            "invoice_number": invoice_number,
            "invoice_date": invoice_date,
            "supplier_name": supplier_name,
            "customer_name": customer_name,
            "subtotal": subtotal,
            "tax": tax,
            "total": total,
            "currency": currency,
        }
        missing = [k for k, v in required_fields.items() if v is None]
        if not line_items:
            missing.append("line_items")
        uncertain = [k for k, v in conf.items() if v < 0.85]
        if not line_items:
            uncertain.append("line_items")

        fallback = ExtractedInvoiceSchema(
            invoice_number=invoice_number,
            invoice_date=invoice_date,
            supplier_name=supplier_name,
            customer_name=customer_name,
            subtotal=subtotal,
            tax=tax,
            total=total,
            currency=currency,
            line_items=line_items,
            source_page_number=1,
            source_text_evidence=evidence,
            confidence_scores=conf,
            overall_confidence=round(max(0.5, 0.98 - len(missing) * 0.05), 2),
            missing_fields=missing,
            uncertain_fields=uncertain,
        )
        if not self.api_key.strip():
            return fallback
        return self._extract_with_gemini(pages, fallback)

    def _extract_with_gemini(
        self,
        pages: List[Dict[str, Any]],
        fallback: ExtractedInvoiceSchema,
    ) -> ExtractedInvoiceSchema:
        page_text = "\n\n".join(
            f"--- PAGE {page.get('page_number', 1)} ---\n"
            f"{str(page.get('extracted_text', ''))[:3000]}"
            for page in pages[:15]
        )
        full_text = "\n".join(str(page.get("extracted_text", "")) for page in pages)
        request = Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent",
            data=json.dumps(
                {
                    "systemInstruction": {
                        "parts": [
                            {
                                "text": (
                                    "Extract only information explicitly present in the supplied "
                                    "pages. Never infer or invent a value. Return null for missing or "
                                    "ambiguous header fields. For every non-null header value, provide "
                                    "an exact, short source_text_evidence quote that contains it. Every "
                                    "line item must include an exact quote containing its description, "
                                    "quantity, unit price, and amount; omit incomplete line items. "
                                    "Preserve dates as written. A currency symbol alone does not "
                                    "establish a currency code. Return monetary values as strings."
                                )
                            }
                        ]
                    },
                    "contents": [{"role": "user", "parts": [{"text": page_text}]}],
                    "generationConfig": {
                        "temperature": 0,
                        "responseMimeType": "application/json",
                        "responseSchema": GEMINI_INVOICE_RESPONSE_SCHEMA,
                    },
                }
            ).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key.strip(),
            },
            method="POST",
        )

        try:
            with urlopen(request, timeout=20) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            try:
                error_payload = json.loads(exc.read().decode("utf-8"))
                detail = error_payload.get("error", {}).get("message")
            except (UnicodeDecodeError, json.JSONDecodeError, AttributeError):
                detail = None
            suffix = f": {detail}" if detail else ""
            raise RuntimeError(
                f"Gemini invoice extraction failed ({exc.code}){suffix}"
            ) from exc
        except (URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise RuntimeError("Gemini invoice extraction request failed") from exc

        try:
            text = "".join(
                part.get("text", "")
                for part in payload["candidates"][0]["content"]["parts"]
            )
            extracted = json.loads(text)
        except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
            raise RuntimeError(
                "Gemini invoice extraction returned invalid structured content"
            ) from exc
        if not isinstance(extracted, dict):
            raise RuntimeError("Gemini invoice extraction response must be a JSON object")

        page_number = extracted.get("source_page_number")
        if (
            not isinstance(page_number, int)
            or not 1 <= page_number <= max(1, len(pages))
        ):
            page_number = fallback.source_page_number

        raw_line_items = extracted.get("line_items", [])
        if not isinstance(raw_line_items, list):
            raise RuntimeError("Gemini invoice extraction returned invalid line items")

        model_line_items: List[LineItemSchema] = []
        for item in raw_line_items:
            if not isinstance(item, dict):
                continue
            description = item.get("description")
            quantity = parse_decimal(str(item.get("quantity", "")))
            unit_price = parse_decimal(str(item.get("unit_price", "")))
            amount = parse_decimal(str(item.get("amount", "")))
            quote = item.get("source_text_evidence")
            if not isinstance(description, str) or not description.strip():
                continue
            if quantity is None or unit_price is None or amount is None:
                continue
            if not _evidence_quote_exists(quote, page_text):
                continue
            if _normalize_evidence_text(description) not in _normalize_evidence_text(quote):
                continue
            if not all(
                _amount_appears_in_evidence(value, quote)
                for value in (str(quantity), str(unit_price), str(amount))
            ):
                continue
            model_line_items.append(
                LineItemSchema(
                    description=description.strip(),
                    quantity=str(quantity),
                    unit_price=str(unit_price),
                    amount=str(amount),
                    source_page=page_number,
                    confidence=0.96,
                )
            )

        model_evidence = extracted.get("source_text_evidence")
        if not isinstance(model_evidence, dict):
            model_evidence = {}

        field_names = (
            "invoice_number",
            "invoice_date",
            "supplier_name",
            "customer_name",
            "subtotal",
            "tax",
            "total",
            "currency",
        )
        values: Dict[str, Optional[str]] = {}
        source_text_evidence: Dict[str, str] = {}
        confidence_scores = dict(fallback.confidence_scores)
        rejected_fields: List[str] = []
        for field_name in field_names:
            candidate = extracted.get(field_name)
            quote = model_evidence.get(field_name)
            if (
                isinstance(candidate, str)
                and candidate.strip()
                and _evidence_supports_value(
                    field_name, candidate.strip(), quote, page_text
                )
            ):
                value = candidate.strip()
                if field_name == "currency":
                    value = value.upper()
                values[field_name] = value
                source_text_evidence[field_name] = quote
                confidence_scores[field_name] = 0.96
                continue

            if isinstance(candidate, str) and candidate.strip():
                rejected_fields.append(field_name)

            fallback_value = getattr(fallback, field_name)
            fallback_quote = fallback.source_text_evidence.get(field_name)
            if (
                fallback_value
                and _evidence_supports_value(
                    field_name, fallback_value, fallback_quote, full_text
                )
            ):
                values[field_name] = fallback_value
                source_text_evidence[field_name] = fallback_quote
            else:
                values[field_name] = None
                confidence_scores[field_name] = 0.25 if field_name in rejected_fields else 0

        line_items = model_line_items or fallback.line_items
        required_fields = {field: values[field] for field in field_names}
        missing = [field for field, value in required_fields.items() if value is None]
        if not line_items:
            missing.append("line_items")

        allowed_uncertain_fields = set(field_names) | {"line_items"}
        raw_uncertain_fields = extracted.get("uncertain_fields", [])
        model_uncertain_fields = (
            [
                field
                for field in raw_uncertain_fields
                if isinstance(field, str) and field in allowed_uncertain_fields
            ]
            if isinstance(raw_uncertain_fields, list)
            else []
        )
        uncertain_fields = list(
            dict.fromkeys(
                fallback.uncertain_fields
                + model_uncertain_fields
                + rejected_fields
                + (
                    ["line_items"]
                    if not line_items or len(model_line_items) < len(raw_line_items)
                    else []
                )
            )
        )
        return replace(
            fallback,
            invoice_number=values["invoice_number"],
            invoice_date=values["invoice_date"],
            supplier_name=values["supplier_name"],
            customer_name=values["customer_name"],
            subtotal=values["subtotal"],
            tax=values["tax"],
            total=values["total"],
            currency=values["currency"],
            line_items=line_items,
            source_page_number=page_number,
            source_text_evidence=source_text_evidence,
            confidence_scores=confidence_scores,
            overall_confidence=round(max(0.5, 0.98 - len(missing) * 0.05), 2),
            missing_fields=missing,
            uncertain_fields=uncertain_fields,
        )
