"""
Dedicated Python Financial Validation & Cross-Verification Engine
Uses decimal.Decimal arithmetic exclusively (never float) with configurable rounding tolerance.
"""

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from datetime import datetime
import re
from typing import List, Dict, Any, Optional, Tuple


VALID_CURRENCIES = {"USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "INR", "SGD"}


def parse_decimal(value: Any) -> Optional[Decimal]:
    if value is None:
        return None
    s = str(value).strip()
    s = re.sub(r"[,$\s€£¥₹]", "", s)
    if not s:
        return None
    try:
        return Decimal(s).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except InvalidOperation:
        return None


def normalize_supplier(name: Optional[str]) -> str:
    if not name:
        return ""
    lowered = name.lower()
    lowered = re.sub(r"\b(inc|llc|ltd|corp|corporation|gmbh|plc|co|company)\b\.?", "", lowered)
    return re.sub(r"[^a-z0-9]", "", lowered).strip()


def validate_invoice_record(
    invoice: Dict[str, Any],
    existing_invoices: Optional[List[Dict[str, Any]]] = None,
    tolerance_str: str = "0.02",
    low_confidence_threshold: float = 0.82,
) -> Dict[str, Any]:
    issues: List[Dict[str, Any]] = []
    tolerance = Decimal(tolerance_str)

    inv_num = (invoice.get("invoice_number") or "").strip()
    inv_date = (invoice.get("invoice_date") or "").strip()
    supplier = (invoice.get("supplier_name") or "").strip()
    customer = (invoice.get("customer_name") or "").strip()
    currency = (invoice.get("currency") or "").strip().upper()

    # 1. Missing supplier detection
    if not supplier:
        issues.append(
            {
                "issue_type": "missing_supplier",
                "severity": "high",
                "field_name": "supplier_name",
                "description": "Supplier name is missing from invoice.",
                "expected_value": "Non-empty vendor name",
                "actual_value": None,
            }
        )

    if not customer:
        issues.append(
            {
                "issue_type": "missing_customer",
                "severity": "medium",
                "field_name": "customer_name",
                "description": "Customer / bill-to name is missing from invoice.",
                "expected_value": "Non-empty customer name",
                "actual_value": None,
            }
        )

    # 2. Missing invoice number detection
    if not inv_num:
        issues.append(
            {
                "issue_type": "missing_invoice_number",
                "severity": "high",
                "field_name": "invoice_number",
                "description": "Invoice number is missing.",
                "expected_value": "Unique Invoice ID",
                "actual_value": None,
            }
        )

    # 3. Missing or invalid date detection
    if not inv_date:
        issues.append(
            {
                "issue_type": "missing_date",
                "severity": "medium",
                "field_name": "invoice_date",
                "description": "Invoice date is missing.",
                "expected_value": "YYYY-MM-DD",
                "actual_value": None,
            }
        )
    else:
        valid_date = False
        for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y"):
            try:
                datetime.strptime(inv_date, fmt)
                valid_date = True
                break
            except ValueError:
                continue
        if not valid_date:
            issues.append(
                {
                    "issue_type": "invalid_date",
                    "severity": "medium",
                    "field_name": "invoice_date",
                    "description": f"Invalid calendar date '{inv_date}'.",
                    "expected_value": "YYYY-MM-DD",
                    "actual_value": inv_date,
                }
            )

    # 4. Currency consistency
    if not currency:
        issues.append(
            {
                "issue_type": "currency_inconsistency",
                "severity": "medium",
                "field_name": "currency",
                "description": "Currency code is missing; system never assumes currency.",
                "expected_value": "ISO 4217 code",
                "actual_value": None,
            }
        )
    elif currency not in VALID_CURRENCIES:
        issues.append(
            {
                "issue_type": "currency_inconsistency",
                "severity": "low",
                "field_name": "currency",
                "description": f"Non-standard currency '{currency}'.",
                "expected_value": "ISO 4217 code",
                "actual_value": currency,
            }
        )

    # 5. Decimal arithmetic validation
    subtotal_raw = invoice.get("subtotal")
    tax_raw = invoice.get("tax")
    discount_raw = invoice.get("discount")
    shipping_raw = invoice.get("shipping")
    subtotal_dec = parse_decimal(subtotal_raw)
    tax_dec = parse_decimal(tax_raw)
    discount_dec = parse_decimal(discount_raw)
    shipping_dec = parse_decimal(shipping_raw)
    total_dec = parse_decimal(invoice.get("total"))

    for field_name, raw_value, parsed_value, severity in (
        ("subtotal", subtotal_raw, subtotal_dec, "critical"),
        ("tax", tax_raw, tax_dec, "high"),
        ("discount", discount_raw, discount_dec, "high"),
        ("shipping", shipping_raw, shipping_dec, "high"),
    ):
        if raw_value is not None and str(raw_value).strip() and parsed_value is None:
            issues.append(
                {
                    "issue_type": "invalid_numeric_value",
                    "severity": severity,
                    "field_name": field_name,
                    "description": f"{field_name.capitalize()} is not a valid decimal amount.",
                    "expected_value": "Numeric decimal value",
                    "actual_value": str(raw_value),
                }
            )
        elif field_name in {"subtotal", "tax"} and (
            raw_value is None or not str(raw_value).strip()
        ):
            issues.append(
                {
                    "issue_type": "missing_required_field",
                    "severity": severity,
                    "field_name": field_name,
                    "description": (
                        f"{field_name.capitalize()} is missing; enter 0 when no amount applies."
                        if field_name == "tax"
                        else "Invoice subtotal is missing."
                    ),
                    "expected_value": "Numeric decimal value",
                    "actual_value": None,
                }
            )

    discount_dec = abs(discount_dec or Decimal("0.00"))
    shipping_dec = shipping_dec or Decimal("0.00")

    if total_dec is None:
        issues.append(
            {
                "issue_type": "missing_required_field",
                "severity": "critical",
                "field_name": "total",
                "description": "Total amount is missing or invalid numeric value.",
                "expected_value": "Decimal amount",
                "actual_value": str(invoice.get("total")),
            }
        )
    elif total_dec < Decimal("0.00"):
        issues.append(
            {
                "issue_type": "suspicious_negative_amount",
                "severity": "critical",
                "field_name": "total",
                "description": f"Total amount ({total_dec}) is negative.",
                "expected_value": ">= 0.00",
                "actual_value": str(total_dec),
            }
        )

    if subtotal_dec is not None and subtotal_dec < Decimal("0.00"):
        issues.append(
            {
                "issue_type": "suspicious_negative_amount",
                "severity": "high",
                "field_name": "subtotal",
                "description": f"Subtotal ({subtotal_dec}) is negative.",
                "expected_value": ">= 0.00",
                "actual_value": str(subtotal_dec),
            }
        )

    # 6. Subtotal + Tax - Discount + Shipping vs Total
    if subtotal_dec is not None and tax_dec is not None and total_dec is not None:
        expected_total = (subtotal_dec + tax_dec - discount_dec + shipping_dec).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        if abs(expected_total - total_dec) > tolerance:
            issues.append(
                {
                    "issue_type": "subtotal_tax_mismatch",
                    "severity": "critical",
                    "field_name": "total",
                    "description": (
                        f"Subtotal ({subtotal_dec}) + Tax ({tax_dec}) - Discount ({discount_dec}) "
                        f"+ Shipping ({shipping_dec}) = {expected_total} != Total ({total_dec})."
                    ),
                    "expected_value": str(expected_total),
                    "actual_value": str(total_dec),
                }
            )

    # 7. Line items vs Subtotal
    line_items = invoice.get("line_items") or []
    if line_items:
        line_sum = Decimal("0.00")
        invalid_line_item = False
        for idx, item in enumerate(line_items):
            qty_raw = item.get("quantity")
            unit_raw = item.get("unit_price")
            amount_raw = item.get("amount")
            desc = str(item.get("description") or "")
            qty = parse_decimal(qty_raw)
            unit = parse_decimal(unit_raw)
            amt = parse_decimal(amount_raw)

            invalid_field = next(
                (
                    (field, value)
                    for field, value, parsed in (
                        ("quantity", qty_raw, qty),
                        ("unit_price", unit_raw, unit),
                        ("amount", amount_raw, amt),
                    )
                    if parsed is None
                ),
                None,
            )
            if not desc.strip() or invalid_field:
                invalid_line_item = True
                field_name, bad_value = invalid_field or ("description", desc)
                issues.append(
                    {
                        "issue_type": "invalid_line_item",
                        "severity": "high",
                        "field_name": f"line_items[{idx}].{field_name}",
                        "description": (
                            f"Line item #{idx + 1} has a missing description or invalid numeric value."
                        ),
                        "expected_value": (
                            "Description and valid quantity, unit price, and amount"
                        ),
                        "actual_value": str(bad_value),
                    }
                )
                continue

            assert qty is not None and unit is not None and amt is not None
            if qty <= Decimal("0.00"):
                invalid_line_item = True
                issues.append(
                    {
                        "issue_type": "invalid_line_item",
                        "severity": "high",
                        "field_name": f"line_items[{idx}].quantity",
                        "description": f"Line item #{idx + 1} quantity must be greater than zero.",
                        "expected_value": "> 0",
                        "actual_value": str(qty),
                    }
                )

            if amt < Decimal("0.00") and "discount" not in desc.lower() and "credit" not in desc.lower():
                issues.append(
                    {
                        "issue_type": "suspicious_negative_amount",
                        "severity": "high",
                        "field_name": f"line_items[{idx}].amount",
                        "description": f"Line item '{desc}' has negative amount {amt}.",
                        "expected_value": ">= 0.00",
                        "actual_value": str(amt),
                    }
                )

            expected_line_amt = (qty * unit).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if abs(expected_line_amt - amt) > tolerance:
                issues.append(
                    {
                        "issue_type": "line_item_sum_mismatch",
                        "severity": "high",
                        "field_name": f"line_items[{idx}].amount",
                        "description": f"Line #{idx + 1} qty ({qty}) * unit ({unit}) = {expected_line_amt} != {amt}.",
                        "expected_value": str(expected_line_amt),
                        "actual_value": str(amt),
                    }
                )
            line_sum += amt

        if (
            not invalid_line_item
            and subtotal_dec is not None
            and abs(line_sum - subtotal_dec) > tolerance
        ):
            issues.append(
                {
                    "issue_type": "line_item_sum_mismatch",
                    "severity": "critical",
                    "field_name": "subtotal",
                    "description": f"Line items sum ({line_sum}) != Subtotal ({subtotal_dec}).",
                    "expected_value": str(line_sum),
                    "actual_value": str(subtotal_dec),
                }
            )
    else:
        issues.append(
            {
                "issue_type": "missing_line_items",
                "severity": "medium",
                "field_name": "line_items",
                "description": "No invoice line items were extracted.",
                "expected_value": "At least one line item",
                "actual_value": None,
            }
        )

    # 8. Low confidence field detection
    conf_scores = invoice.get("confidence_scores") or {}
    for field_key, score in conf_scores.items():
        if isinstance(score, (int, float)) and score < low_confidence_threshold:
            issues.append(
                {
                    "issue_type": "low_confidence_field",
                    "severity": "medium",
                    "field_name": field_key,
                    "description": f"Field '{field_key}' has low extraction confidence ({score:.2f}).",
                    "expected_value": f">= {low_confidence_threshold:.2f}",
                    "actual_value": f"{score:.2f}",
                }
            )

    # 9. Duplicate detection
    is_duplicate = False
    norm_sup = normalize_supplier(supplier)
    for existing in existing_invoices or []:
        ex_num = (existing.get("invoice_number") or "").strip()
        ex_sup = normalize_supplier(existing.get("supplier_name"))
        ex_tot = parse_decimal(existing.get("total"))

        same_num = bool(inv_num and ex_num and inv_num.upper() == ex_num.upper())
        same_sup = bool(norm_sup and ex_sup and norm_sup == ex_sup)
        same_tot = bool(
            total_dec is not None
            and ex_tot is not None
            and abs(total_dec - ex_tot) <= tolerance
        )

        if (same_num and same_sup) or (same_num and same_tot):
            is_duplicate = True
            issues.append(
                {
                    "issue_type": "duplicate_invoice",
                    "severity": "critical",
                    "field_name": "invoice_number",
                    "description": f"Likely duplicate of invoice '{ex_num}' from '{supplier}'.",
                    "expected_value": "Unique invoice",
                    "actual_value": inv_num,
                }
            )
            break

    return {
        "issues": issues,
        "is_duplicate": is_duplicate,
        "review_required": len(issues) > 0,
    }


def cross_verify_documents(
    source_doc: Dict[str, Any],
    target_doc: Dict[str, Any],
    tolerance_str: str = "0.02",
) -> Dict[str, Any]:
    tolerance = Decimal(tolerance_str)
    results: List[Dict[str, Any]] = []

    str_fields = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "currency"]
    for f in str_fields:
        s_val = (source_doc.get(f) or "").strip() or None
        t_val = (target_doc.get(f) or "").strip() or None
        if not s_val and not t_val:
            status = "needs_review"
        elif not s_val and t_val:
            status = "missing_in_source"
        elif s_val and not t_val:
            status = "missing_in_target"
        else:
            s_cmp = normalize_supplier(s_val) if "name" in f else s_val.upper()
            t_cmp = normalize_supplier(t_val) if "name" in f else t_val.upper()
            status = "matched" if s_cmp == t_cmp else "mismatched"
        results.append(
            {
                "field_name": f,
                "source_value": s_val,
                "target_value": t_val,
                "match_status": status,
            }
        )

    dec_fields = ["subtotal", "tax", "total"]
    for f in dec_fields:
        s_dec = parse_decimal(source_doc.get(f))
        t_dec = parse_decimal(target_doc.get(f))
        if s_dec is None and t_dec is None:
            status = "needs_review"
        elif s_dec is None:
            status = "missing_in_source"
        elif t_dec is None:
            status = "missing_in_target"
        else:
            status = "matched" if abs(s_dec - t_dec) <= tolerance else "mismatched"
        results.append(
            {
                "field_name": f,
                "source_value": str(s_dec) if s_dec is not None else None,
                "target_value": str(t_dec) if t_dec is not None else None,
                "match_status": status,
            }
        )

    matched = sum(1 for r in results if r["match_status"] == "matched")
    mismatched = sum(1 for r in results if r["match_status"] == "mismatched")
    overall = "mismatched" if mismatched > 0 else ("matched" if matched == len(results) else "needs_review")

    return {
        "verification_status": overall,
        "results": results,
    }
