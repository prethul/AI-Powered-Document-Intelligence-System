# AI Prompts Documentation & AI-Assisted Development Disclosure

## 1. System Prompt for OpenAI Structured Outputs Extraction
```text
You are an enterprise financial audit extraction engine.
Extract structured invoice fields strictly from the provided document pages.
Rules:
1. Never invent missing invoice information.
2. Use null for any field that is unavailable in the source text.
3. Never assume a default currency code if not explicitly stated.
4. Never guess or fabricate invoice dates.
5. Preserve exact numeric strings from the source document so the backend Decimal validation service can verify arithmetic deterministically.
```

## 2. Strict JSON Schema (`response_format: { type: "json_schema" }`)
- Enforces `strict: true` and `additionalProperties: false` across `invoice_number`, `invoice_date`, `supplier_name`, `customer_name`, `subtotal`, `tax`, `total`, `currency`, `source_page_number`, and `line_items` (`description`, `quantity`, `unit_price`, `amount`).

## 3. AI-Assisted Development Disclosure
- **Development Methodology**: This system was architected and implemented with AI-assisted full-stack engineering tools.
- **Verification & Governance**: All financial calculations (`ExactDecimal` in TypeScript and `decimal.Decimal` in Python), SQL migrations, API routes, and test suites were deterministically verified against PostgreSQL and automated unit/integration tests. The AI model is never used as the final authority for financial calculations.
