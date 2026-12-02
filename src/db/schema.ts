import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  real,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    fullName: text("full_name").notNull(),
    role: text("role").notNull().default("auditor"), // admin | auditor | reviewer | viewer
    organization: text("organization").notNull().default("FinSight Enterprise Corp"),
    supabaseUid: text("supabase_uid"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("users_email_idx").on(table.email)]
);

export const documents = pgTable(
  "documents",
  {
    id: serial("id").primaryKey(),
    filename: text("filename").notNull(),
    fileType: text("file_type").notNull(), // PDF | JPG | JPEG | PNG | TIFF | XLSX | XLS | CSV
    mimeType: text("mime_type").notNull().default("application/pdf"),
    fileSize: integer("file_size").notNull(),
    storagePath: text("storage_path").notNull(),
    checksum: text("checksum").notNull(),
    pageCount: integer("page_count").notNull().default(1),
    processingStatus: text("processing_status").notNull().default("queued"), // queued | processing | completed | review_required | failed
    validationStatus: text("validation_status").notNull().default("pending"), // valid | issues_found | pending | failed
    isScanned: boolean("is_scanned").notNull().default(false),
    ocrEngine: text("ocr_engine").notNull().default("pymupdf_direct"), // pymupdf_direct | google_document_ai | tesseract_ocr | openpyxl_pandas | csv_parser
    processingDurationMs: integer("processing_duration_ms").default(0),
    uploadedBy: integer("uploaded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    uploadedByEmail: text("uploaded_by_email").default("auditor@finsight.ai"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("documents_status_idx").on(table.processingStatus),
    index("documents_checksum_idx").on(table.checksum),
    index("documents_file_type_idx").on(table.fileType),
  ]
);

export const documentPages = pgTable(
  "document_pages",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    sheetName: text("sheet_name"),
    extractedText: text("extracted_text").notNull().default(""),
    extractionMethod: text("extraction_method").notNull().default("pymupdf_direct"), // pymupdf_direct | google_document_ai | tesseract_ocr | openpyxl_worksheet | csv_stream
    processingStatus: text("processing_status").notNull().default("completed"), // completed | failed | corrupted_recovered
    confidenceScore: real("confidence_score").default(0.98),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("doc_pages_doc_id_idx").on(table.documentId, table.pageNumber),
    index("doc_pages_extracted_text_fts_idx").using(
      "gin",
      sql`to_tsvector('english', ${table.extractedText})`
    ),
  ]
);

export interface ExtractedInvoiceJson {
  invoice_number: string | null;
  invoice_date: string | null;
  due_date?: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  subtotal: string | null;
  tax: string | null;
  discount?: string | null;
  shipping?: string | null;
  total: string | null;
  currency: string | null;
  source_page_number: number;
  source_text_evidence: Record<string, string>;
  missing_fields: string[];
  uncertain_fields: string[];
  line_items: Array<{
    description: string;
    quantity: string;
    unit_price: string;
    amount: string;
  }>;
  extraction_model: string;
  extraction_mode: "gemini_structured" | "deterministic_parser";
}

export interface ConfidenceDataJson {
  overall: number;
  fields: Record<string, number>;
  low_confidence_threshold: number;
}

export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    invoiceNumber: text("invoice_number"),
    invoiceDate: text("invoice_date"),
    dueDate: text("due_date"),
    supplierName: text("supplier_name"),
    normalizedSupplier: text("normalized_supplier"),
    customerName: text("customer_name"),
    subtotal: text("subtotal"), // Stored as exact Decimal string e.g. "12450.00"
    tax: text("tax"),
    discount: text("discount").default("0.00"),
    shipping: text("shipping").default("0.00"),
    total: text("total"),
    currency: text("currency"),
    sourcePageNumber: integer("source_page_number").default(1),
    extractedJson: jsonb("extracted_json").$type<ExtractedInvoiceJson>(),
    confidenceData: jsonb("confidence_data").$type<ConfidenceDataJson>(),
    reviewStatus: text("review_status").notNull().default("approved"), // approved | review_required | corrected | pending_review
    isDuplicate: boolean("is_duplicate").notNull().default(false),
    duplicateOfInvoiceId: integer("duplicate_of_invoice_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("invoices_doc_id_idx").on(table.documentId),
    index("invoices_inv_number_idx").on(table.invoiceNumber),
    index("invoices_supplier_idx").on(table.normalizedSupplier),
    index("invoices_review_status_idx").on(table.reviewStatus),
  ]
);

export const invoiceLineItems = pgTable(
  "invoice_line_items",
  {
    id: serial("id").primaryKey(),
    invoiceId: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    lineNumber: integer("line_number").notNull().default(1),
    description: text("description").notNull(),
    quantity: text("quantity").notNull().default("1"),
    unitPrice: text("unit_price").notNull().default("0.00"),
    amount: text("amount").notNull().default("0.00"),
    sourcePage: integer("source_page").default(1),
    confidence: real("confidence").default(0.96),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("line_items_invoice_id_idx").on(table.invoiceId)]
);

export const processingJobs = pgTable(
  "processing_jobs",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    jobType: text("job_type").notNull().default("full_pipeline"), // full_pipeline | ocr_extraction | ai_extraction | financial_validation | reprocess
    status: text("status").notNull().default("queued"), // queued | running | completed | failed | retrying
    progress: integer("progress").notNull().default(0),
    currentStage: text("current_stage").default("Queued in Redis Worker"),
    batchInfo: jsonb("batch_info").$type<{
      total_pages: number;
      processed_pages: number;
      batch_size: number;
      failed_pages: number[];
      worker_node: string;
    }>(),
    retryCount: integer("retry_count").notNull().default(0),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("jobs_doc_id_idx").on(table.documentId),
    index("jobs_status_idx").on(table.status),
  ]
);

export const validationIssues = pgTable(
  "validation_issues",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    invoiceId: integer("invoice_id").references(() => invoices.id, {
      onDelete: "cascade",
    }),
    issueType: text("issue_type").notNull(),
    // missing_supplier | missing_invoice_number | missing_date | subtotal_tax_mismatch |
    // line_item_sum_mismatch | duplicate_invoice | currency_inconsistency |
    // suspicious_negative_amount | pdf_excel_mismatch | low_confidence_field | invalid_date
    severity: text("severity").notNull().default("high"), // critical | high | medium | low
    description: text("description").notNull(),
    fieldName: text("field_name").notNull(),
    expectedValue: text("expected_value"),
    actualValue: text("actual_value"),
    resolutionStatus: text("resolution_status").notNull().default("open"), // open | resolved | ignored
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("val_issues_doc_id_idx").on(table.documentId),
    index("val_issues_inv_id_idx").on(table.invoiceId),
    index("val_issues_status_idx").on(table.resolutionStatus),
    index("val_issues_severity_idx").on(table.severity),
  ]
);

export const correctionHistory = pgTable(
  "correction_history",
  {
    id: serial("id").primaryKey(),
    invoiceId: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    fieldName: text("field_name").notNull(),
    previousValue: text("previous_value"),
    correctedValue: text("corrected_value"),
    correctedBy: text("corrected_by").notNull().default("auditor@finsight.ai"),
    reason: text("reason").default("Manual auditor verification & override"),
    correctedAt: timestamp("corrected_at").defaultNow().notNull(),
  },
  (table) => [index("corr_history_inv_id_idx").on(table.invoiceId)]
);

export const documentRelations = pgTable(
  "document_relations",
  {
    id: serial("id").primaryKey(),
    sourceDocumentId: integer("source_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    targetDocumentId: integer("target_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull().default("pdf_to_excel"), // pdf_to_excel | pdf_to_pdf | invoice_to_po
    verificationStatus: text("verification_status")
      .notNull()
      .default("needs_review"), // matched | mismatched | needs_review
    matchScore: real("match_score").default(0),
    summaryJson: jsonb("summary_json").$type<{
      matched_count: number;
      mismatched_count: number;
      missing_count: number;
      notes: string;
    }>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("doc_rel_source_idx").on(table.sourceDocumentId),
    index("doc_rel_target_idx").on(table.targetDocumentId),
  ]
);

export const crossVerificationResults = pgTable(
  "cross_verification_results",
  {
    id: serial("id").primaryKey(),
    relationId: integer("relation_id")
      .notNull()
      .references(() => documentRelations.id, { onDelete: "cascade" }),
    sourceDocumentId: integer("source_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    targetDocumentId: integer("target_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    fieldName: text("field_name").notNull(),
    sourceValue: text("source_value"),
    targetValue: text("target_value"),
    matchStatus: text("match_status").notNull(), // matched | mismatched | missing_in_source | missing_in_target | needs_review
    variance: text("variance"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("cv_results_rel_id_idx").on(table.relationId)]
);

export const documentEmbeddings = pgTable(
  "document_embeddings",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull().default(0),
    chunkText: text("chunk_text").notNull(),
    embedding: jsonb("embedding").$type<number[]>().notNull(),
    metadata: jsonb("metadata").$type<{
      page_number: number;
      invoice_number?: string | null;
      supplier_name?: string | null;
      embedding_model: string;
    }>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("doc_embeddings_doc_id_idx").on(table.documentId)]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userEmail: text("user_email").notNull().default("auditor@finsight.ai"),
    userRole: text("user_role").notNull().default("auditor"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    details: jsonb("details"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("audit_logs_created_at_idx").on(table.createdAt)]
);
