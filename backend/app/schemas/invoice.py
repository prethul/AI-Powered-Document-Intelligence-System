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
    discount: Optional[str] = None
    shipping: Optional[str] = None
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


GEMINI_INVOICE_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "invoice_number": {"type": "STRING", "nullable": True},
        "invoice_date": {"type": "STRING", "nullable": True},
        "supplier_name": {"type": "STRING", "nullable": True},
        "customer_name": {"type": "STRING", "nullable": True},
        "subtotal": {"type": "STRING", "nullable": True},
        "tax": {"type": "STRING", "nullable": True},
        "total": {"type": "STRING", "nullable": True},
        "currency": {"type": "STRING", "nullable": True},
        "source_page_number": {"type": "INTEGER"},
        "line_items": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "description": {"type": "STRING"},
                    "quantity": {"type": "STRING"},
                    "unit_price": {"type": "STRING"},
                    "amount": {"type": "STRING"},
                    "source_text_evidence": {"type": "STRING"},
                },
                "required": [
                    "description",
                    "quantity",
                    "unit_price",
                    "amount",
                    "source_text_evidence",
                ],
            },
        },
        "source_text_evidence": {
            "type": "OBJECT",
            "properties": {
                field: {"type": "STRING", "nullable": True}
                for field in [
                    "invoice_number",
                    "invoice_date",
                    "supplier_name",
                    "customer_name",
                    "subtotal",
                    "tax",
                    "total",
                    "currency",
                ]
            },
            "required": [
                "invoice_number",
                "invoice_date",
                "supplier_name",
                "customer_name",
                "subtotal",
                "tax",
                "total",
                "currency",
            ],
        },
        "uncertain_fields": {
            "type": "ARRAY",
            "items": {
                "type": "STRING",
                "enum": [
                    "invoice_number",
                    "invoice_date",
                    "supplier_name",
                    "customer_name",
                    "subtotal",
                    "tax",
                    "total",
                    "currency",
                    "line_items",
                ],
            },
        },
    },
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
        "source_text_evidence",
        "uncertain_fields",
    ],
}
