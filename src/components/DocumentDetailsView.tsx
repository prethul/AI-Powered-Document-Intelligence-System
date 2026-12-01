"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  FileText,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Save,
  Plus,
  Trash2,
  History,
  ShieldAlert,
  Sparkles,
  ArrowLeft,
  Layers,
  Eye,
  Code2,
} from "lucide-react";
import type {
  DocumentRecord,
  DocumentPageRecord,
  InvoiceRecord,
  LineItemRecord,
  ValidationIssueRecord,
  CorrectionHistoryRecord,
} from "@/types/intelligence";

interface DocumentDetailsViewProps {
  documentId: number;
  currentUserEmail: string;
  onBack: () => void;
  onDataUpdated: () => void;
}

function formatExtractedTextForDisplay(rawText: string): string {
  const namedEntities: Record<string, string> = {
    amp: "&",
    apos: "'",
    copy: "\u00a9",
    euro: "\u20ac",
    gt: ">",
    ldquo: "\u201c",
    lsquo: "\u2018",
    lt: "<",
    mdash: "\u2014",
    nbsp: " ",
    ndash: "\u2013",
    pound: "\u00a3",
    quot: '"',
    rdquo: "\u201d",
    reg: "\u00ae",
    rsquo: "\u2019",
  };
  const decodedText = rawText.replace(
    /&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi,
    (entity, value: string) => {
      if (value.startsWith("#")) {
        const codePoint = value[1]?.toLowerCase() === "x"
          ? Number.parseInt(value.slice(2), 16)
          : Number.parseInt(value.slice(1), 10);
        return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : entity;
      }
      return namedEntities[value.toLowerCase()] || entity;
    }
  );

  return decodedText
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!doctype[^>]*>/gi, "")
    .replace(/<\s*(script|style|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*br\b[^>]*>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "\n- ")
    .replace(/<\s*tr\b[^>]*>/gi, "\n")
    .replace(/<\/\s*(p|div|li|tr|h[1-6]|section|article)\s*>/gi, "\n")
    .replace(/<\/?\s*(td|th)\b[^>]*>/gi, " | ")
    .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+[^<>]*?)?\s*\/?>/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function DocumentDetailsView({
  documentId,
  currentUserEmail,
  onBack,
  onDataUpdated,
}: DocumentDetailsViewProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [pages, setPages] = useState<DocumentPageRecord[]>([]);
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [lineItems, setLineItems] = useState<LineItemRecord[]>([]);
  const [issues, setIssues] = useState<ValidationIssueRecord[]>([]);
  const [history, setHistory] = useState<CorrectionHistoryRecord[]>([]);

  // Left Viewer Controls
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [previewMode, setPreviewMode] = useState<"rendered" | "ocr_raw">(
    "rendered"
  );

  // Editable Invoice Form State
  const [form, setForm] = useState({
    invoiceNumber: "",
    invoiceDate: "",
    supplierName: "",
    customerName: "",
    subtotal: "",
    tax: "",
    total: "",
    currency: "",
    reason: "Manual auditor verification and field correction",
  });

  const loadDocumentDetails = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/documents/${documentId}`);
      if (!res.ok) throw new Error("Failed to load document details");
      const data = await res.json();
      setDoc(data.document);
      setPages(data.pages || []);
      setInvoice(data.invoice);
      setLineItems(
        (data.lineItems || []).map((li: LineItemRecord, idx: number) => ({
          ...li,
          lineNumber: li.lineNumber || idx + 1,
        }))
      );
      setIssues(data.validationIssues || []);
      setHistory(data.correctionHistory || []);

      if (data.invoice) {
        setForm({
          invoiceNumber: data.invoice.invoiceNumber || "",
          invoiceDate: data.invoice.invoiceDate || "",
          supplierName: data.invoice.supplierName || "",
          customerName: data.invoice.customerName || "",
          subtotal: data.invoice.subtotal || "",
          tax: data.invoice.tax || "",
          total: data.invoice.total || "",
          currency: data.invoice.currency || "",
          reason: "Manual auditor verification and field correction",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error loading document",
      });
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadDocumentDetails();
  }, [loadDocumentDetails]);

  const handleSaveCorrections = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          lineItems,
          correctedBy: currentUserEmail,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to save corrections");
      }
      const updated = await res.json();
      setFeedback({
        type: "success",
        text: `Saved ${updated.changesRecorded?.length || 0} field modification(s) and re-ran ExactDecimal financial validation.`,
      });
      await loadDocumentDetails();
      onDataUpdated();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Save failed",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setReprocessing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/documents/${documentId}/reprocess`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Reprocess failed");
      setFeedback({
        type: "success",
        text: "Document reprocessed through OCR, AI Schema Extractor, and Decimal Validation Engine.",
      });
      await loadDocumentDetails();
      onDataUpdated();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Reprocess error",
      });
    } finally {
      setReprocessing(false);
    }
  };

  const handleDownloadDocument = () => {
    if (!doc) return;
    const fullText = pages
      .map(
        (p) =>
          `=== PAGE ${p.pageNumber}${p.sheetName ? ` (${p.sheetName})` : ""} ===\n${p.extractedText}`
      )
      .join("\n\n");
    const blob = new Blob([fullText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      {
        lineNumber: prev.length + 1,
        description: "New Service / Item",
        quantity: "1.00",
        unitPrice: "0.00",
        amount: "0.00",
        sourcePage: currentPage,
        confidence: 1.0,
      },
    ]);
  };

  const removeLineItem = (idx: number) => {
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateLineItem = (
    idx: number,
    key: keyof LineItemRecord,
    val: string
  ) => {
    setLineItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, [key]: val };
        if (key === "quantity" || key === "unitPrice") {
          const q = parseFloat(key === "quantity" ? val : item.quantity) || 0;
          const u = parseFloat(key === "unitPrice" ? val : item.unitPrice) || 0;
          updated.amount = (q * u).toFixed(2);
        }
        return updated;
      })
    );
  };

  if (loading || !doc) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
          <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
          <span>Loading two-column document intelligence inspector...</span>
        </div>
      </div>
    );
  }

  const activePageObj =
    pages.find((p) => p.pageNumber === currentPage) || pages[0];
  const confFields = invoice?.confidenceData?.fields || {};
  const evidenceMap = invoice?.extractedJson?.source_text_evidence || {};
  const openIssues = issues.filter((i) => i.resolutionStatus === "open");

  const getFieldConfidenceBadge = (fieldKey: string) => {
    const score = confFields[fieldKey] ?? invoice?.confidenceData?.overall ?? 0.95;
    const pct = Math.round(score * 100);
    if (pct >= 90) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          {pct}% conf
        </span>
      );
    }
    if (pct >= 80) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          {pct}% conf
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
        {pct}% low conf
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Documents
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {doc.filename}
              </h2>
              <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {doc.fileType}
              </span>
              {doc.processingStatus === "completed" &&
              doc.validationStatus === "valid" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Valid
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Review Required ({openIssues.length} Open Issue
                  {openIssues.length === 1 ? "" : "s"})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              SHA-256: {doc.checksum.slice(0, 24)}... | Engine: {doc.ocrEngine}{" "}
              | Pages: {doc.pageCount} | Duration: {doc.processingDurationMs}ms
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReprocess}
            disabled={reprocessing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${reprocessing ? "animate-spin" : ""}`}
            />
            {reprocessing ? "Reprocessing..." : "Reprocess Pipeline"}
          </button>
          <button
            onClick={handleDownloadDocument}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download Document
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-xs underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TWO-COLUMN SPLIT INTERFACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: PDF / IMAGE / WORKSHEET PREVIEW & CONTROLS */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
          {/* Viewer Toolbar */}
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            {/* Page Navigation */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-200">
                Page {currentPage} of { Math.max(1, pages.length) }
              </span>
              <button
                onClick={() =>
                  setCurrentPage((p) => Math.min(pages.length || 1, p + 1))
                }
                disabled={currentPage >= pages.length}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setZoom((z) => Math.max(75, z - 25))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono px-2 text-slate-700 dark:text-slate-200">
                {zoom}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(150, z + 25))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-950 p-0.5 text-xs">
              <button
                onClick={() => setPreviewMode("rendered")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition ${
                  previewMode === "rendered"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Document View
              </button>
              <button
                onClick={() => setPreviewMode("ocr_raw")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition ${
                  previewMode === "ocr_raw"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                OCR Text
              </button>
            </div>
          </div>

          {/* Worksheet selector if multi-sheet Excel */}
          {pages.some((p) => p.sheetName) && (
            <div className="px-4 py-2 bg-indigo-50/60 dark:bg-indigo-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
              <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Worksheets:
              </span>
              {pages.map((p) => (
                <button
                  key={p.pageNumber}
                  onClick={() => setCurrentPage(p.pageNumber)}
                  className={`px-2.5 py-1 rounded text-xs font-mono transition ${
                    currentPage === p.pageNumber
                      ? "bg-indigo-600 text-white font-semibold"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {p.sheetName || `Sheet ${p.pageNumber}`}
                </button>
              ))}
            </div>
          )}

          {/* Document Canvas Container */}
          <div className="p-6 bg-slate-100 dark:bg-slate-950 min-h-[580px] max-h-[760px] overflow-auto flex justify-center">
            <div
              style={{
                transform: `scale(${zoom / 100})`,
                transformOrigin: "top center",
              }}
              className="w-full max-w-[640px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-md p-6 transition-transform"
            >
              {previewMode === "rendered" ? (
                <div className="space-y-5 text-slate-800 dark:text-slate-100">
                  {/* Simulated Physical Invoice Sheet Header */}
                  <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {doc.isScanned
                          ? `Scanned Document (${doc.ocrEngine})`
                          : `Digital ${doc.fileType} (${doc.ocrEngine})`}
                      </span>
                      <h3 className="text-lg font-bold mt-2">
                        {formatExtractedTextForDisplay(
                          invoice?.supplierName || "Supplier Unspecified"
                        )}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Billed To:{" "}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {formatExtractedTextForDisplay(
                            invoice?.customerName || "N/A"
                          )}
                        </span>
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-xs text-slate-400">INVOICE NO</div>
                      <div className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                        {formatExtractedTextForDisplay(
                          invoice?.invoiceNumber || "MISSING"
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Date:{" "}
                        {formatExtractedTextForDisplay(
                          invoice?.invoiceDate || "MISSING"
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Line Items Preview on Page */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Extracted Line Items (Page {currentPage})
                    </div>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="text-left py-1.5">Description</th>
                          <th className="text-right py-1.5 font-mono">Qty</th>
                          <th className="text-right py-1.5 font-mono">
                            Unit Price
                          </th>
                          <th className="text-right py-1.5 font-mono">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {lineItems.map((li, i) => (
                          <tr key={i}>
                            <td className="py-2 pr-2">
                              {formatExtractedTextForDisplay(li.description)}
                            </td>
                            <td className="py-2 text-right font-mono">
                              {li.quantity}
                            </td>
                            <td className="py-2 text-right font-mono">
                              {li.unitPrice}
                            </td>
                            <td className="py-2 text-right font-mono font-semibold">
                              {li.amount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Totals Box */}
                  <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="w-56 space-y-1.5 text-xs font-mono">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Subtotal:</span>
                        <span>
                          {invoice?.currency || ""} {invoice?.subtotal || "0.00"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Tax:</span>
                        <span>
                          {invoice?.currency || ""} {invoice?.tax || "0.00"}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5 text-slate-900 dark:text-white">
                        <span>Total:</span>
                        <span>
                          {invoice?.currency || ""} {invoice?.total || "0.00"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Source Page Text Stream */}
                  <div className="pt-4 border-t border-dashed border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                      <span>
                        Page {activePageObj?.pageNumber || 1} Extracted Text
                        Stream
                      </span>
                      <span className="font-mono">
                        Method: {activePageObj?.extractionMethod || doc.ocrEngine}{" "}
                        | Conf:{" "}
                        {Math.round(
                          (activePageObj?.confidenceScore || 0.96) * 100
                        )}
                        %
                      </span>
                    </div>
                    <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                      {formatExtractedTextForDisplay(
                        activePageObj?.extractedText ||
                          "No text extracted on this page."
                      )}
                    </pre>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between text-xs font-mono text-slate-500 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                    <span>
                      OCR / TEXT STREAM — PAGE {activePageObj?.pageNumber}
                    </span>
                    <span>
                      CONFIDENCE:{" "}
                      {Math.round(
                        (activePageObj?.confidenceScore || 0.95) * 100
                      )}
                      %
                    </span>
                  </div>
                  <pre className="text-xs font-mono whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed">
                    {formatExtractedTextForDisplay(
                      activePageObj?.extractedText || ""
                    )}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: STRUCTURED AI EXTRACTION, CONFIDENCE & MANUAL CORRECTION FORM */}
        <div className="lg:col-span-6 space-y-6">
          {/* Validation Issues Alert Banner if any open issues */}
          {openIssues.length > 0 && (
            <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold text-sm">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>
                    {openIssues.length} Financial / Extraction Validation Issue
                    {openIssues.length === 1 ? "" : "s"} Require Review
                  </span>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                  ExactDecimal Engine
                </span>
              </div>
              <div className="space-y-2">
                {openIssues.map((iss) => (
                  <div
                    key={iss.id}
                    className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-amber-200/70 dark:border-amber-800/60 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold uppercase text-rose-600 dark:text-rose-400">
                        [{iss.severity}] {iss.issueType}
                      </span>
                      <span className="font-mono text-slate-500">
                        Field: {iss.fieldName}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      {iss.description}
                    </p>
                    {(iss.expectedValue || iss.actualValue) && (
                      <div className="flex items-center gap-4 pt-1 font-mono text-[11px]">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Expected: {iss.expectedValue || "N/A"}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">
                          Actual: {iss.actualValue || "NULL"}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Fields & Editor Card */}
          <form
            onSubmit={handleSaveCorrections}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  AI Extracted Invoice Fields & Auditor Override
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Source Page Reference: Page {invoice?.sourcePageNumber || 1} |
                  Overall Confidence:{" "}
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {Math.round(
                      (invoice?.confidenceData?.overall || 0.95) * 100
                    )}
                    %
                  </span>
                </p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving & Validating..." : "Save Corrections"}
              </button>
            </div>

            {/* Structured Fields Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Invoice Number */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Invoice Number
                  </label>
                  {getFieldConfidenceBadge("invoice_number")}
                </div>
                <input
                  type="text"
                  value={form.invoiceNumber}
                  onChange={(e) =>
                    setForm({ ...form, invoiceNumber: e.target.value })
                  }
                  placeholder="NULL (Missing)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {evidenceMap.invoice_number && (
                  <p className="text-[11px] text-slate-400 font-mono mt-1 truncate">
                    Evidence: &ldquo;{evidenceMap.invoice_number}&rdquo;
                  </p>
                )}
              </div>

              {/* Invoice Date */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Invoice Date (YYYY-MM-DD)
                  </label>
                  {getFieldConfidenceBadge("invoice_date")}
                </div>
                <input
                  type="text"
                  value={form.invoiceDate}
                  onChange={(e) =>
                    setForm({ ...form, invoiceDate: e.target.value })
                  }
                  placeholder="NULL (Never guessed)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Supplier Name */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Supplier Name
                  </label>
                  {getFieldConfidenceBadge("supplier_name")}
                </div>
                <input
                  type="text"
                  value={form.supplierName}
                  onChange={(e) =>
                    setForm({ ...form, supplierName: e.target.value })
                  }
                  placeholder="NULL (Missing)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Customer Name */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Customer Name
                  </label>
                  {getFieldConfidenceBadge("customer_name")}
                </div>
                <input
                  type="text"
                  value={form.customerName}
                  onChange={(e) =>
                    setForm({ ...form, customerName: e.target.value })
                  }
                  placeholder="NULL (Missing)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Subtotal */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Subtotal (Decimal)
                  </label>
                  {getFieldConfidenceBadge("subtotal")}
                </div>
                <input
                  type="text"
                  value={form.subtotal}
                  onChange={(e) =>
                    setForm({ ...form, subtotal: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Tax */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tax / VAT (Decimal)
                  </label>
                  {getFieldConfidenceBadge("tax")}
                </div>
                <input
                  type="text"
                  value={form.tax}
                  onChange={(e) => setForm({ ...form, tax: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Total */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Total Amount (Decimal)
                  </label>
                  {getFieldConfidenceBadge("total")}
                </div>
                <input
                  type="text"
                  value={form.total}
                  onChange={(e) => setForm({ ...form, total: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Currency */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Currency (ISO 4217)
                  </label>
                  {getFieldConfidenceBadge("currency")}
                </div>
                <input
                  type="text"
                  value={form.currency}
                  onChange={(e) =>
                    setForm({ ...form, currency: e.target.value.toUpperCase() })
                  }
                  placeholder="USD / EUR / GBP"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Line Items Interactive Editor */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Extracted Line Items ({lineItems.length})
                </span>
                <button
                  type="button"
                  onClick={addLineItem}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Line Item
                </button>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {lineItems.map((li, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg border border-slate-200 dark:border-slate-700/70"
                  >
                    <div className="col-span-5">
                      <input
                        type="text"
                        value={li.description}
                        onChange={(e) =>
                          updateLineItem(idx, "description", e.target.value)
                        }
                        placeholder="Description"
                        className="w-full px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="text"
                        value={li.quantity}
                        onChange={(e) =>
                          updateLineItem(idx, "quantity", e.target.value)
                        }
                        placeholder="Qty"
                        className="w-full px-2 py-1 text-xs font-mono text-right rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="text"
                        value={li.unitPrice}
                        onChange={(e) =>
                          updateLineItem(idx, "unitPrice", e.target.value)
                        }
                        placeholder="Unit"
                        className="w-full px-2 py-1 text-xs font-mono text-right rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="text"
                        value={li.amount}
                        onChange={(e) =>
                          updateLineItem(idx, "amount", e.target.value)
                        }
                        placeholder="Amount"
                        className="w-full px-2 py-1 text-xs font-mono font-semibold text-right rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeLineItem(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Remove Line Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Correction Audit Note */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Audit Correction Reason (Logged to PostgreSQL{" "}
                <code className="font-mono">correction_history</code>)
              </label>
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
              />
            </div>
          </form>

          {/* Correction History Audit Log */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-indigo-600" />
              Manual Review & Correction History ({history.length})
            </h4>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No manual field overrides recorded for this invoice yet. Edit any
                field above and click &ldquo;Save Corrections&rdquo; to append an
                immutable audit record.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {h.fieldName}
                      </span>
                      :{" "}
                      <span className="font-mono line-through text-rose-500">
                        {h.previousValue || "NULL"}
                      </span>{" "}
                      →{" "}
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {h.correctedValue || "NULL"}
                      </span>
                      {h.reason && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Reason: {h.reason}
                        </p>
                      )}
                    </div>
                    <div className="text-right text-[11px] text-slate-400 font-mono">
                      <div>{h.correctedBy}</div>
                      <div>{new Date(h.correctedAt).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
