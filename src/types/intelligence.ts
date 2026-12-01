export type NavSection =
  | "dashboard"
  | "documents"
  | "upload"
  | "queue"
  | "invoices"
  | "document-detail"
  | "validation"
  | "cross-verification"
  | "search"
  | "analytics"
  | "settings";

export interface DocumentRecord {
  id: number;
  filename: string;
  fileType: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  checksum: string;
  pageCount: number;
  processingStatus:
    | "queued"
    | "processing"
    | "completed"
    | "review_required"
    | "failed";
  validationStatus: "valid" | "issues_found" | "pending" | "failed";
  isScanned: boolean;
  ocrEngine: string;
  processingDurationMs: number;
  uploadedByEmail: string;
  createdAt: string;
  updatedAt: string;
  invoice?: InvoiceRecord | null;
  openIssuesCount?: number;
  totalIssuesCount?: number;
}

export interface DocumentPageRecord {
  id: number;
  documentId: number;
  pageNumber: number;
  sheetName: string | null;
  extractedText: string;
  extractionMethod: string;
  processingStatus: string;
  confidenceScore: number;
}

export interface LineItemRecord {
  id?: number;
  invoiceId?: number;
  lineNumber: number;
  description: string;
  quantity: string;
  unitPrice: string;
  amount: string;
  sourcePage?: number;
  confidence?: number;
}

export interface InvoiceRecord {
  id: number;
  documentId: number;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  supplierName: string | null;
  normalizedSupplier: string | null;
  customerName: string | null;
  subtotal: string | null;
  tax: string | null;
  discount: string | null;
  shipping: string | null;
  total: string | null;
  currency: string | null;
  sourcePageNumber: number;
  extractedJson?: {
    invoice_number: string | null;
    invoice_date: string | null;
    supplier_name: string | null;
    customer_name: string | null;
    subtotal: string | null;
    tax: string | null;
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
    extraction_mode: string;
  };
  confidenceData?: {
    overall: number;
    fields: Record<string, number>;
    low_confidence_threshold: number;
  };
  reviewStatus: string;
  isDuplicate: boolean;
  duplicateOfInvoiceId: number | null;
  createdAt: string;
  filename?: string;
  fileType?: string;
  lineItemsCount?: number;
  openIssuesCount?: number;
}

export interface ValidationIssueRecord {
  id: number;
  documentId: number;
  invoiceId: number | null;
  issueType: string;
  severity: "critical" | "high" | "medium" | "low";
  description: string;
  fieldName: string;
  expectedValue: string | null;
  actualValue: string | null;
  resolutionStatus: "open" | "resolved" | "ignored";
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  filename?: string;
  fileType?: string;
  invoiceNumber?: string | null;
  supplierName?: string | null;
}

export interface CorrectionHistoryRecord {
  id: number;
  invoiceId: number;
  documentId: number;
  fieldName: string;
  previousValue: string | null;
  correctedValue: string | null;
  correctedBy: string;
  reason: string | null;
  correctedAt: string;
}

export interface ProcessingJobRecord {
  id: number;
  documentId: number;
  jobType: string;
  status: string;
  progress: number;
  currentStage: string;
  batchInfo?: {
    total_pages: number;
    processed_pages: number;
    batch_size: number;
    failed_pages: number[];
    worker_node: string;
  };
  retryCount: number;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
  filename?: string;
  fileType?: string;
  pageCount?: number;
  ocrEngine?: string;
  durationMs?: number;
}
