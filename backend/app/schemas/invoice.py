from typing import List, Optional, Dict, Any
from dataclasses import dataclass, field, asdict


@dataclass
class LineItemSchema:
    description: str
    quantity: str
    unit_price: str
    amount: str
    source_page: int = 1
    confidence: float = 0.96

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class ExtractedInvoiceSchema:
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    supplier_name: Optional[str] = None
    customer_name: Optional[str] = None
    subtotal: Optional[str] = None
    tax: Optional[str] = None
    discount: Optional[str] = "0.00"
    shipping: Optional[str] = "0.00"
    total: Optional[str] = None
    currency: Optional[str] = None
    line_items: List[LineItemSchema] = field(default_factory=list)
    source_page_number: int = 1
    source_text_evidence: Dict[str, str] = field(default_factory=dict)
    confidence_scores: Dict[str, float] = field(default_factory=dict)
    overall_confidence: float = 0.95
    missing_fields: List[str] = field(default_factory=list)
    uncertain_fields: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


OPENAI_INVOICE_JSON_SCHEMA: Dict[str, Any] = {
    "name": "invoice_extraction",
    "strict": True,
    "schema": {
        "type": "object",
        "additionalProperties": False,
        "required": [
            "invoice_number",
            "invoice_date",
            "supplier_name",
            "customer_name",
            "subtotal",
            "tax",
            "total",
            "currency",
            "source_page_number",
            "line_items",
        ],
        "properties": {
            "invoice_number": {"type": ["string", "null"]},
            "invoice_date": {"type": ["string", "null"]},
            "supplier_name": {"type": ["string", "null"]},
            "customer_name": {"type": ["string", "null"]},
            "subtotal": {"type": ["string", "null"]},
            "tax": {"type": ["string", "null"]},
            "total": {"type": ["string", "null"]},
            "currency": {"type": ["string", "null"]},
            "source_page_number": {"type": "integer"},
            "line_items": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["description", "quantity", "unit_price", "amount"],
                    "properties": {
                        "description": {"type": "string"},
                        "quantity": {"type": "string"},
                        "unit_price": {"type": "string"},
                        "amount": {"type": "string"},
                    },
                },
            },
        },
    },
}
