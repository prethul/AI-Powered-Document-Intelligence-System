# AI Prompts Documentation & AI-Assisted Development Disclosure

## 1. System Prompt for Gemini Structured Invoice Extraction
```text
You are an enterprise financial audit extraction engine.
Extract structured invoice fields strictly from the provided document pages.
Rules:
1. Never infer or invent missing invoice information; use null for unavailable or ambiguous header fields.
2. Provide an exact source-text quote for every non-null header field.
3. Never assume a currency code from a symbol alone or guess invoice dates.
4. Preserve invoice dates as written and return monetary values as strings.
5. Include a line item only when its description, quantity, unit price, and amount are all supported by one exact source-text quote.
6. List ambiguous fields in uncertain_fields.
```

## 2. Gemini JSON Response Schema
- Constrains the JSON response to `invoice_number`, `invoice_date`, `supplier_name`, `customer_name`, `subtotal`, `tax`, `total`, `currency`, `source_page_number`, `line_items`, `source_text_evidence`, and `uncertain_fields`.
- The persisted extraction JSON also includes `missing_fields`; fields without verified source evidence remain null, and incomplete line items are omitted.

## 3. AI-Assisted Development Disclosure
- **Development Methodology**: This system was architected and implemented with AI-assisted full-stack engineering tools.
- **Verification & Governance**: All financial calculations (`ExactDecimal` in TypeScript and `decimal.Decimal` in Python), SQL migrations, API routes, and test suites were deterministically verified against PostgreSQL and automated unit/integration tests. The AI model is never used as the final authority for financial calculations.
