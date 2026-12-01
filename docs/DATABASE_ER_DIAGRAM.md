# Database Entity-Relationship (ER) Diagram & Security Schema

## 1. Mermaid ER Diagram

```mermaid
erDiagram
    users ||--o{ documents : uploads
    documents ||--|{ document_pages : contains
    documents ||--o| invoices : extracts
    documents ||--|{ processing_jobs : tracks
    documents ||--o{ validation_issues : flags
    documents ||--o{ document_embeddings : indexes
    invoices ||--|{ invoice_line_items : itemizes
    invoices ||--o{ validation_issues : validates
    invoices ||--o{ correction_history : audits
    documents ||--o{ document_relations : compares_source
    documents ||--o{ document_relations : compares_target
    document_relations ||--|{ cross_verification_results : details

    users {
        int id PK
        text email UK
        text full_name
        text role
        text organization
        timestamp created_at
    }

    documents {
        int id PK
        text filename
        text file_type
        int file_size
        text storage_path
        text checksum
        int page_count
        text processing_status
        text validation_status
        int uploaded_by FK
        timestamp created_at
    }

    document_pages {
        int id PK
        int document_id FK
        int page_number
        text sheet_name
        text extracted_text
        text extraction_method
        text processing_status
        real confidence_score
    }

    invoices {
        int id PK
        int document_id FK
        text invoice_number
        text invoice_date
        text supplier_name
        text customer_name
        text subtotal
        text tax
        text total
        text currency
        jsonb extracted_json
        jsonb confidence_data
        text review_status
    }

    invoice_line_items {
        int id PK
        int invoice_id FK
        int line_number
        text description
        text quantity
        text unit_price
        text amount
    }

    processing_jobs {
        int id PK
        int document_id FK
        text job_type
        text status
        int progress
        int retry_count
        text error_message
        timestamp started_at
        timestamp completed_at
    }

    validation_issues {
        int id PK
        int document_id FK
        int invoice_id FK
        text issue_type
        text severity
        text description
        text field_name
        text expected_value
        text actual_value
        text resolution_status
    }

    correction_history {
        int id PK
        int invoice_id FK
        int document_id FK
        text field_name
        text previous_value
        text corrected_value
        text corrected_by
        timestamp corrected_at
    }

    document_relations {
        int id PK
        int source_document_id FK
        int target_document_id FK
        text relation_type
        text verification_status
        real match_score
    }

    cross_verification_results {
        int id PK
        int relation_id FK
        int source_document_id FK
        int target_document_id FK
        text field_name
        text source_value
        text target_value
        text match_status
    }

    document_embeddings {
        int id PK
        int document_id FK
        text chunk_text
        jsonb embedding
        jsonb metadata
    }
```
