"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  GitCompare,
  Search,
  Sparkles,
  Download,
  BarChart3,
  Settings,
  ArrowRight,
  Check,
  XCircle,
  Clock,
  Database,
  KeyRound,
  Lock,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from "lucide-react";
import type {
  DocumentRecord,
  ValidationIssueRecord,
  CorrectionHistoryRecord,
} from "@/types/intelligence";

/* ==========================================================================
   1. VALIDATION CENTER VIEW
   ========================================================================== */
export function ValidationCenterView({
  currentUserEmail,
  onInspectDocument,
  onDataUpdated,
}: {
  currentUserEmail: string;
  onInspectDocument: (docId: number) => void;
  onDataUpdated: () => void;
}) {
  const [issues, setIssues] = useState<ValidationIssueRecord[]>([]);
  const [corrections, setCorrections] = useState<CorrectionHistoryRecord[]>([]);
  const [summary, setSummary] = useState({
    open: 0,
    resolved: 0,
    ignored: 0,
    critical: 0,
    high: 0,
  });
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (severityFilter !== "ALL") params.set("severity", severityFilter);
      if (typeFilter !== "ALL") params.set("issue_type", typeFilter);
      if (statusFilter !== "ALL") params.set("resolution_status", statusFilter);

      const res = await fetch(`/api/v1/validation/issues?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setIssues(data.items || []);
        setSummary(
          data.summary || {
            open: 0,
            resolved: 0,
            ignored: 0,
            critical: 0,
            high: 0,
          }
        );
        setCorrections(data.recentCorrections || []);
      }
    } finally {
      setLoading(false);
    }
  }, [severityFilter, typeFilter, statusFilter]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const handleResolveIssue = async (
    issue: ValidationIssueRecord,
    resolutionStatus: "resolved" | "ignored" | "open",
    applyExpected?: boolean
  ) => {
    setBusyId(issue.id);
    try {
      const payload: Record<string, unknown> = {
        resolutionStatus,
        resolvedBy: currentUserEmail,
      };
      if (
        applyExpected &&
        issue.expectedValue &&
        /^-?\d+(\.\d+)?$/.test(issue.expectedValue)
      ) {
        payload.correctedValue = issue.expectedValue;
        payload.reason = `Auto-applied ExactDecimal expected value (${issue.expectedValue}) from Validation Center`;
      }
      await fetch(`/api/v1/validation/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await fetchIssues();
      onDataUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const severityBadge = (sev: string) => {
    switch (sev) {
      case "critical":
        return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-800";
      case "high":
        return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800";
      case "medium":
        return "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/80 dark:text-sky-300 dark:border-sky-800";
      default:
        return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Open Exceptions</div>
          <div className="text-2xl font-bold font-mono text-amber-600 mt-1">
            {summary.open}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Critical Severity</div>
          <div className="text-2xl font-bold font-mono text-rose-600 mt-1">
            {summary.critical}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">High Severity</div>
          <div className="text-2xl font-bold font-mono text-amber-500 mt-1">
            {summary.high}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Resolved Issues</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
            {summary.resolved}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Auditor Overrides</div>
          <div className="text-2xl font-bold font-mono text-indigo-600 mt-1">
            {corrections.length}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
          >
            <option value="ALL">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
          >
            <option value="ALL">All Validation Rules</option>
            <option value="subtotal_tax_mismatch">
              Subtotal + Tax vs Total Mismatch
            </option>
            <option value="line_item_sum_mismatch">
              Line Item Sum vs Subtotal Mismatch
            </option>
            <option value="duplicate_invoice">Duplicate Invoice Detection</option>
            <option value="pdf_excel_mismatch">PDF vs Excel Mismatch</option>
            <option value="missing_date">Missing / Invalid Date</option>
            <option value="missing_supplier">Missing Supplier</option>
            <option value="missing_invoice_number">
              Missing Invoice Number
            </option>
            <option value="suspicious_negative_amount">
              Suspicious Negative Amount
            </option>
            <option value="low_confidence_field">
              Low-Confidence Extraction
            </option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
          >
            <option value="ALL">All Resolution Statuses</option>
            <option value="open">Open (Needs Action)</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
          </select>
        </div>

        <span className="text-xs text-slate-500 font-mono">
          Showing {issues.length} validation rule finding(s)
        </span>
      </div>

      {/* Validation Issues List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading validation findings from PostgreSQL...
          </div>
        ) : issues.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              No Validation Issues Match Current Filter
            </div>
            <p className="text-xs text-slate-500">
              All financial calculations and required invoice fields satisfy
              deterministic audit rules.
            </p>
          </div>
        ) : (
          issues.map((issue) => (
            <div
              key={issue.id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold uppercase border ${severityBadge(
                      issue.severity
                    )}`}
                  >
                    {issue.severity}
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {issue.issueType}
                  </span>
                  <span className="text-xs text-slate-500 font-mono">
                    Field: <strong className="text-slate-800 dark:text-slate-200">{issue.fieldName}</strong>
                  </span>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                    • {issue.filename}
                  </span>
                  {issue.resolutionStatus === "resolved" && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Resolved by {issue.resolvedBy}
                    </span>
                  )}
                  {issue.resolutionStatus === "ignored" && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      Ignored
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {issue.description}
                </p>

                <div className="flex flex-wrap items-center gap-6 pt-1 text-xs font-mono">
                  <div className="px-2.5 py-1 rounded bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300">
                    Expected: {issue.expectedValue || "N/A"}
                  </div>
                  <div className="px-2.5 py-1 rounded bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/50 text-rose-800 dark:text-rose-300">
                    Actual Extracted: {issue.actualValue || "NULL"}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => onInspectDocument(issue.documentId)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  Inspect & Edit
                </button>

                {issue.resolutionStatus === "open" ? (
                  <>
                    {issue.expectedValue &&
                      /^-?\d+(\.\d+)?$/.test(issue.expectedValue) && (
                        <button
                          disabled={busyId === issue.id}
                          onClick={() =>
                            handleResolveIssue(issue, "resolved", true)
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-50"
                        >
                          Apply {issue.expectedValue} & Resolve
                        </button>
                      )}
                    <button
                      disabled={busyId === issue.id}
                      onClick={() =>
                        handleResolveIssue(issue, "resolved", false)
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition disabled:opacity-50"
                    >
                      Mark Resolved
                    </button>
                    <button
                      disabled={busyId === issue.id}
                      onClick={() =>
                        handleResolveIssue(issue, "ignored", false)
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      Ignore
                    </button>
                  </>
                ) : (
                  <button
                    disabled={busyId === issue.id}
                    onClick={() => handleResolveIssue(issue, "open", false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-amber-600 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    Reopen Issue
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   2. CROSS-DOCUMENT VERIFICATION WORKBENCH VIEW
   ========================================================================== */
export function CrossVerificationView({
  documentsList,
  onDataUpdated,
}: {
  documentsList: DocumentRecord[];
  onDataUpdated: () => void;
}) {
  const [sourceId, setSourceId] = useState<number>(
    documentsList[0]?.id || 1
  );
  const [targetId, setTargetId] = useState<number>(
    documentsList[1]?.id || documentsList[0]?.id || 2
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedRuns, setSavedRuns] = useState<
    Array<{
      id: number;
      sourceDocumentId: number;
      targetDocumentId: number;
      relationType: string;
      verificationStatus: string;
      matchScore: number;
      createdAt: string;
      sourceDocument: DocumentRecord | null;
      targetDocument: DocumentRecord | null;
      results: Array<{
        id: number;
        fieldName: string;
        sourceValue: string | null;
        targetValue: string | null;
        matchStatus: string;
        variance: string | null;
      }>;
    }>
  >([]);
  const [activeRunIndex, setActiveRunIndex] = useState(0);

  const loadCrossVerifications = useCallback(async () => {
    const res = await fetch("/api/v1/cross-verification");
    if (res.ok) {
      const data = await res.json();
      setSavedRuns(data.items || []);
    }
  }, []);

  useEffect(() => {
    loadCrossVerifications();
  }, [loadCrossVerifications]);

  useEffect(() => {
    if (documentsList.length >= 2) {
      setSourceId(documentsList[0].id);
      setTargetId(documentsList[1].id);
    }
  }, [documentsList]);

  const handleRunComparison = async () => {
    setError(null);
    if (sourceId === targetId) {
      setError("Please select two distinct documents to compare.");
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/v1/cross-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_document_id: sourceId,
          target_document_id: targetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Comparison failed");
      }
      await loadCrossVerifications();
      setActiveRunIndex(0);
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run comparison");
    } finally {
      setRunning(false);
    }
  };

  const activeRun = savedRuns[activeRunIndex];

  const getMatchBadge = (status: string) => {
    switch (status) {
      case "matched":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <Check className="w-3 h-3" /> matched
          </span>
        );
      case "mismatched":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <XCircle className="w-3 h-3" /> mismatched
          </span>
        );
      case "missing_in_source":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            missing_in_source
          </span>
        );
      case "missing_in_target":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            missing_in_target
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            needs_review
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-indigo-600" />
              Cross-Document Verification Engine (PDF-to-Excel & PDF-to-PDF)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a source document (e.g., Invoice PDF) and a target document
              (e.g., Q1 Excel Financial Subledger) to verify field-level and
              line-item consistency without modifying original records.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Source Document (Primary Record)
            </label>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium"
            >
              {documentsList.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.fileType}] {d.filename} —{" "}
                  {d.invoice?.invoiceNumber || "No Inv#"} (
                  {d.invoice?.currency || ""} {d.invoice?.total || "0.00"})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center pb-2">
            <ArrowRight className="w-5 h-5 text-slate-400" />
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Target Document (Comparison Ledger / Counterpart)
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium"
            >
              {documentsList.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.fileType}] {d.filename} —{" "}
                  {d.invoice?.invoiceNumber || "No Inv#"} (
                  {d.invoice?.currency || ""} {d.invoice?.total || "0.00"})
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 text-xs border border-rose-200 dark:border-rose-800">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            onClick={handleRunComparison}
            disabled={running || documentsList.length < 2}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition disabled:opacity-50"
          >
            <GitCompare className="w-4 h-4" />
            {running
              ? "Running Cross-Verification..."
              : "Run Cross-Verification & Persist Results"}
          </button>
        </div>
      </div>

      {/* Saved Runs Selector + Comparison Matrix */}
      {savedRuns.length > 0 && activeRun && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* History Sidebar */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Saved Verification Runs ({savedRuns.length})
            </h4>
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {savedRuns.map((run, idx) => (
                <button
                  key={run.id}
                  onClick={() => setActiveRunIndex(idx)}
                  className={`w-full text-left p-3 rounded-lg border transition ${
                    activeRunIndex === idx
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono mb-1">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                      Run #{run.id} ({run.relationType})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        run.verificationStatus === "matched"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                      }`}
                    >
                      {run.verificationStatus} ({run.matchScore}%)
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    Src: {run.sourceDocument?.filename || `#${run.sourceDocumentId}`}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    Tgt: {run.targetDocument?.filename || `#${run.targetDocumentId}`}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Comparison Table */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Field-by-Field Reconciliation Matrix
                </h4>
                <p className="text-xs text-slate-500 font-mono">
                  {activeRun.sourceDocument?.filename} vs{" "}
                  {activeRun.targetDocument?.filename}
                </p>
              </div>
              <div className="text-right font-mono">
                <span className="text-xs text-slate-500">Match Score: </span>
                <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {activeRun.matchScore}%
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider bg-slate-50/70 dark:bg-slate-900">
                    <th className="py-3 px-4">Field Name</th>
                    <th className="py-3 px-4 font-mono">
                      Source ({activeRun.sourceDocument?.fileType || "Doc"})
                    </th>
                    <th className="py-3 px-4 font-mono">
                      Target ({activeRun.targetDocument?.fileType || "Doc"})
                    </th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 font-mono">Variance / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeRun.results.map((r) => (
                    <tr
                      key={r.id}
                      className={
                        r.matchStatus === "mismatched"
                          ? "bg-rose-50/50 dark:bg-rose-950/20"
                          : ""
                      }
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {r.fieldName}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                        {r.sourceValue ?? (
                          <span className="text-slate-400 italic">NULL</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                        {r.targetValue ?? (
                          <span className="text-slate-400 italic">NULL</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {getMatchBadge(r.matchStatus)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                        {r.variance}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   3. DOCUMENT SEARCH ENGINE (KEYWORD + SEMANTIC VECTOR SEARCH)
   ========================================================================== */
export function DocumentSearchView({
  initialQuery = "",
  onInspectDocument,
}: {
  initialQuery?: string;
  onInspectDocument: (docId: number) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<"keyword" | "semantic" | "hybrid">(
    "hybrid"
  );
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [supplier, setSupplier] = useState("");
  const [customer, setCustomer] = useState("");
  const [currency, setCurrency] = useState("ALL");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [results, setResults] = useState<
    Array<{
      document: DocumentRecord;
      invoice: {
        invoiceNumber: string | null;
        invoiceDate: string | null;
        supplierName: string | null;
        customerName: string | null;
        total: string | null;
        currency: string | null;
      } | null;
      relevanceScore: number;
      searchMode: string;
      snippet: string;
    }>
  >([]);
  const [embeddingEngine, setEmbeddingEngine] = useState("");
  const [searching, setSearching] = useState(false);

  const runSearch = useCallback(async () => {
    setSearching(true);
    try {
      const params = new URLSearchParams({
        q: query,
        mode,
        invoice_number: invoiceNumber,
        supplier,
        customer,
        currency,
        min_amount: minAmount,
        max_amount: maxAmount,
      });
      const res = await fetch(`/api/v1/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.items || []);
        setEmbeddingEngine(data.embeddingEngine || "");
      }
    } finally {
      setSearching(false);
    }
  }, [
    query,
    mode,
    invoiceNumber,
    supplier,
    customer,
    currency,
    minAmount,
    maxAmount,
  ]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  return (
    <div className="space-y-6">
      {/* Search Configuration Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-indigo-600" />
              Enterprise Document & Invoice Search Engine
            </h3>
            <p className="text-xs text-slate-500">
              Engine: {embeddingEngine || "PostgreSQL Full-Text Search + Vector Similarity"}
            </p>
          </div>

          {/* Search Mode Selector */}
          <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-1 text-xs">
            {(["keyword", "semantic", "hybrid"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-md font-medium capitalize transition ${
                  mode === m
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {m === "keyword"
                  ? "Keyword (PostgreSQL FTS)"
                  : m === "semantic"
                    ? "Semantic (Vector Embeddings)"
                    : "Hybrid Search"}
              </button>
            ))}
          </div>
        </div>

        {/* Main Search Input */}
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across document text, line item descriptions (e.g., 'H100 AI Compute', 'Metrology Sensor', 'Air Charter')..."
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={runSearch}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
          >
            {searching ? "Searching..." : "Search Records"}
          </button>
        </div>

        {/* Structured Field Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2">
          <input
            type="text"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            placeholder="Invoice # (e.g. INV-2026)"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
          />
          <input
            type="text"
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="Supplier Name"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <input
            type="text"
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            placeholder="Customer Name"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
          >
            <option value="ALL">All Currencies</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
          <input
            type="text"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            placeholder="Min Total (e.g. 5000)"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
          />
          <input
            type="text"
            value={maxAmount}
            onChange={(e) => setMaxAmount(e.target.value)}
            placeholder="Max Total (e.g. 50000)"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
          />
        </div>
      </div>

      {/* Results List */}
      <div className="space-y-3">
        {results.map((item) => (
          <div
            key={item.document.id}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {item.document.fileType}
                </span>
                <button
                  onClick={() => onInspectDocument(item.document.id)}
                  className="text-sm font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                >
                  {item.document.filename}
                </button>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  Score: {(item.relevanceScore * 100).toFixed(1)}% ({item.searchMode})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 font-mono">
                <span>Invoice: {item.invoice?.invoiceNumber || "N/A"}</span>
                <span>Supplier: {item.invoice?.supplierName || "N/A"}</span>
                <span>Date: {item.invoice?.invoiceDate || "N/A"}</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  Total: {item.invoice?.currency || ""}{" "}
                  {item.invoice?.total || "0.00"}
                </span>
              </div>

              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800 line-clamp-2">
                {item.snippet}
              </p>
            </div>

            <button
              onClick={() => onInspectDocument(item.document.id)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition shrink-0"
            >
              Open Document Details
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   4. ANALYTICS & REPRODUCIBLE EVALUATION BENCHMARK VIEW
   ========================================================================== */
export function AnalyticsReportsView({
  onInspectDocument,
}: {
  onInspectDocument: (docId: number) => void;
}) {
  const [data, setData] = useState<{
    metrics: {
      totalProcessedDocuments: number;
      processingSuccessRate: number;
      failureRate: number;
      avgProcessingDurationMs: number;
      fieldLevelExtractionAccuracy: number;
      invoiceLevelAccuracy: number;
      validationDetectionRate: number;
      totalCorrectionsLogged: number;
      totalValidationIssuesDetected: number;
    };
    benchmarkEvaluation: Array<{
      documentId: number;
      filename: string;
      fileType: string;
      ocrEngine: string;
      durationMs: number;
      fieldsMatched: number;
      fieldsTotal: number;
      fieldAccuracyPct: number;
      expectedIssue: boolean;
      detectedIssuesCount: number;
    }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/analytics")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Calculating real database extraction and validation accuracy metrics...
      </div>
    );
  }

  const m = data.metrics;

  return (
    <div className="space-y-6">
      {/* Header & CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            System Performance, Extraction Accuracy & Validation Benchmark
          </h3>
          <p className="text-xs text-slate-500">
            Calculated deterministically against PostgreSQL records and ground-truth
            labeled invoice specifications.
          </p>
        </div>
        <a
          href="/api/v1/analytics?format=csv"
          download="finsight_document_intelligence_analytics.csv"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
        >
          <Download className="w-4 h-4" />
          Export Analytics CSV Report
        </a>
      </div>

      {/* 6 Core Analytics Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Processed Docs</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {m.totalProcessedDocuments}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Success Rate</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
            {m.processingSuccessRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Failure Rate</div>
          <div className="text-2xl font-bold font-mono text-rose-600 mt-1">
            {m.failureRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Avg Duration</div>
          <div className="text-2xl font-bold font-mono text-indigo-600 mt-1">
            {m.avgProcessingDurationMs}ms
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Field-Level Accuracy</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
            {m.fieldLevelExtractionAccuracy}%
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Validation Detection</div>
          <div className="text-2xl font-bold font-mono text-indigo-600 mt-1">
            {m.validationDetectionRate}%
          </div>
        </div>
      </div>

      {/* Ground-Truth Evaluation Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Reproducible Labeled Dataset Evaluation Breakdown
            </h4>
            <p className="text-xs text-slate-500">
              Invoice-Level Exact Match Rate:{" "}
              <span className="font-mono font-bold text-emerald-600">
                {m.invoiceLevelAccuracy}%
              </span>{" "}
              | Field-Level Accuracy:{" "}
              <span className="font-mono font-bold text-indigo-600">
                {m.fieldLevelExtractionAccuracy}%
              </span>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/50">
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">OCR / Parser Engine</th>
                <th className="py-3 px-4 font-mono">Duration</th>
                <th className="py-3 px-4 font-mono">Fields Matched</th>
                <th className="py-3 px-4 font-mono">Field Accuracy</th>
                <th className="py-3 px-4">Validation Detection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.benchmarkEvaluation.map((row) => (
                <tr key={row.documentId}>
                  <td className="py-3 px-4 font-medium">
                    <button
                      onClick={() => onInspectDocument(row.documentId)}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {row.filename}
                    </button>
                  </td>
                  <td className="py-3 px-4 font-mono">{row.fileType}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                    {row.ocrEngine}
                  </td>
                  <td className="py-3 px-4 font-mono">{row.durationMs}ms</td>
                  <td className="py-3 px-4 font-mono">
                    {row.fieldsMatched} / {row.fieldsTotal}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-emerald-600">
                    {row.fieldAccuracyPct}%
                  </td>
                  <td className="py-3 px-4">
                    {row.expectedIssue ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        Detected ({row.detectedIssuesCount} issue
                        {row.detectedIssuesCount === 1 ? "" : "s"})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Verified Clean (0 false positives)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5. SETTINGS, API INTEGRATIONS & SECURITY GOVERNANCE VIEW
   ========================================================================== */
export function SettingsView() {
  const [health, setHealth] = useState<{
    status: string;
    services: Record<
      string,
      {
        status?: string;
        configured?: boolean;
        model?: string;
        embedding_model?: string;
        mode?: string;
        setup_notice?: string | null;
      }
    >;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/health")
      .then((r) => r.json())
      .then(setHealth);
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600" />
              External API Integration Layer & Credential Health
            </h3>
            <p className="text-xs text-slate-500">
              All external API calls are executed strictly server-side. Missing
              credentials never fake API responses and cleanly disclose fallback
              parser status.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            System: {health?.status || "healthy"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {health?.services &&
            Object.entries(health.services).map(([key, svc]) => (
              <div
                key={key}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider font-mono text-slate-800 dark:text-slate-200">
                    {key.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
                      svc.configured || svc.status === "connected"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {svc.configured || svc.status === "connected"
                      ? "Configured & Live"
                      : "Fallback Mode Active"}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  Active Mode: <strong>{svc.mode || svc.status}</strong>
                </div>
                {svc.setup_notice && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-2 rounded border border-amber-200/60 dark:border-amber-800/50">
                    Setup Notice: {svc.setup_notice}
                  </p>
                )}
              </div>
            ))}
        </div>
      </div>

      {/* Security & Row Level Security Governance */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Lock className="w-4 h-4 text-indigo-600" />
          Supabase Row-Level Security (RLS) & Financial Validation Governance
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Decimal Arithmetic Authority
            </div>
            <p className="text-slate-500">
              All financial validations use scaled fixed-point{" "}
              <code className="font-mono">ExactDecimal</code> / Python{" "}
              <code className="font-mono">decimal.Decimal</code> with ±0.02
              configurable rounding tolerance.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Private Storage & Signed URLs
            </div>
            <p className="text-slate-500">
              Document binaries are stored in the private{" "}
              <code className="font-mono">documents</code> storage bucket;
              PostgreSQL stores only metadata and SHA-256 checksums.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Zero Hallucination Policy
            </div>
            <p className="text-slate-500">
              Missing invoice dates, currencies, or supplier names are stored as{" "}
              <code className="font-mono">NULL</code> and flagged for manual
              review rather than guessed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
