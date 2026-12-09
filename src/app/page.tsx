"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  LayoutDashboard,
  FileText,
  UploadCloud,
  Cpu,
  Receipt,
  ShieldAlert,
  GitCompare,
  Search,
  BarChart3,
  Settings,
  Bell,
  Sun,
  Moon,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Plus,
  Download,
  RefreshCw,
  Trash2,
  Eye,
  ArrowUpDown,
  Copy,
  UserCheck,
  LogOut,
  Menu,
  X,
  FolderOpen,
  Sparkles,
  FileSpreadsheet,
} from "lucide-react";
import type {
  NavSection,
  DocumentRecord,
  InvoiceRecord,
  ProcessingJobRecord,
  ValidationIssueRecord,
} from "@/types/intelligence";
import { DocumentDetailsView } from "@/components/DocumentDetailsView";
import {
  ValidationCenterView,
  CrossVerificationView,
  DocumentSearchView,
  AnalyticsReportsView,
  SettingsView,
} from "@/components/EnterpriseModulesView";

interface DashboardSummaryData {
  metrics: {
    totalDocuments: number;
    successfullyProcessed: number;
    strictlyClean: number;
    processing: number;
    failedDocuments: number;
    reviewRequiredCount: number;
    totalInvoices: number;
    validationIssues: number;
    totalValidationIssuesAllTime: number;
    duplicateDocuments: number;
  };
  charts: {
    byFormat: Array<{
      format: string;
      total: number;
      valid: number;
      issues: number;
      failed: number;
    }>;
    issueDistribution: Array<{ type: string; count: number }>;
    statusBreakdown: Array<{ name: string; count: number; color: string }>;
  };
  recentUploads: DocumentRecord[];
  recentActivity: ProcessingJobRecord[];
  latestValidationIssues: ValidationIssueRecord[];
}

const ALLOWED_EXTENSIONS = [
  "PDF",
  "JPG",
  "JPEG",
  "PNG",
  "TIFF",
  "XLSX",
  "XLS",
  "CSV",
];

export default function EnterpriseDocumentIntelligenceApp() {
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // User / Auth State
  const [currentUser, setCurrentUser] = useState({
    name: "Dipto Howlader Prethul",
    email: "elena.rostova@finsight.ai",
    role: "admin",
    organization: "FinSight Enterprise Audit Corp",
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authEmailInput, setAuthEmailInput] = useState("");
  const [authNameInput, setAuthNameInput] = useState("");

  // Global Search
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");

  // Core Data States
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [documentsList, setDocumentsList] = useState<DocumentRecord[]>([]);
  const [invoicesList, setInvoicesList] = useState<InvoiceRecord[]>([]);
  const [jobsList, setJobsList] = useState<ProcessingJobRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Document Library Filters & Sorting
  const [docSearch, setDocSearch] = useState("");
  const [docFormatFilter, setDocFormatFilter] = useState("ALL");
  const [docStatusFilter, setDocStatusFilter] = useState("ALL");
  const [docValFilter, setDocValFilter] = useState("ALL");
  const [docSortBy, setDocSortBy] = useState("createdAt");
  const [docSortDir, setDocSortDir] = useState<"asc" | "desc">("desc");
  const [docPage, setDocPage] = useState(1);

  // Upload Page State
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  const fetchAllCoreData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [sumRes, docsRes, invsRes, jobsRes] = await Promise.all([
        fetch("/api/v1/dashboard/summary"),
        fetch("/api/v1/documents?limit=100"),
        fetch("/api/v1/invoices"),
        fetch("/api/v1/jobs"),
      ]);

      if (sumRes.ok) {
        setSummary(await sumRes.json());
      }
      if (docsRes.ok) {
        const dJson = await docsRes.json();
        setDocumentsList(dJson.items || []);
      }
      if (invsRes.ok) {
        const iJson = await invsRes.json();
        setInvoicesList(iJson.items || []);
      }
      if (jobsRes.ok) {
        const jJson = await jobsRes.json();
        setJobsList(jJson.items || []);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchAllCoreData();
  }, [fetchAllCoreData]);

  const openDocumentDetails = (docId: number) => {
    setSelectedDocId(docId);
    setActiveNav("document-detail");
  };

  const handleToggleDatasetState = async (
    action: "clear_all" | "seed_sample_data"
  ) => {
    await fetch("/api/v1/dashboard/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await fetchAllCoreData();
  };

  /* ------------------------------------------------------------------
     UPLOAD HANDLERS
     ------------------------------------------------------------------ */
  const validateAndStageFiles = (fileList: FileList | File[]) => {
    setUploadError(null);
    setUploadSuccess(null);
    const incoming = Array.from(fileList);
    const validFiles: File[] = [];

    for (const f of incoming) {
      const ext = f.name.split(".").pop()?.toUpperCase() || "";
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setUploadError(
          `Rejected '${f.name}': Unsupported format (.${ext}). Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`
        );
        continue;
      }
      if (f.size > 50 * 1024 * 1024) {
        setUploadError(`Rejected '${f.name}': Exceeds 50 MB limit.`);
        continue;
      }
      validFiles.push(f);
    }

    if (validFiles.length > 0) {
      setStagedFiles((prev) => [...prev, ...validFiles]);
    }
  };

  const handleBatchUpload = async () => {
    if (stagedFiles.length === 0) return;
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    setUploadProgress(20);

    try {
      const formData = new FormData();
      stagedFiles.forEach((f) => formData.append("files", f));
      setUploadProgress(55);

      const res = await fetch("/api/v1/documents/upload", {
        method: "POST",
        body: formData,
      });
      setUploadProgress(90);

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      setUploadProgress(100);
      setUploadSuccess(
        `Successfully uploaded and processed ${data.count} document(s) through OCR, Gemini extraction, and ExactDecimal Financial Validation.`
      );
      setStagedFiles([]);
      await fetchAllCoreData();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload error");
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 800);
    }
  };

  const handleQuickTemplateUpload = async (template: {
    filename: string;
    content: string;
  }) => {
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const res = await fetch("/api/v1/documents/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(template),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Template upload failed");
      setUploadSuccess(
        `Processed '${template.filename}' (Document #${data.document_id}). Click 'Documents' or 'Inspect' below to view extracted results.`
      );
      await fetchAllCoreData();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (docId: number) => {
    await fetch(`/api/v1/documents/${docId}`, { method: "DELETE" });
    await fetchAllCoreData();
  };

  const handleReprocessDocument = async (docId: number) => {
    await fetch(`/api/v1/documents/${docId}/reprocess`, { method: "POST" });
    await fetchAllCoreData();
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  /* ------------------------------------------------------------------
     NAVIGATION ITEMS
     ------------------------------------------------------------------ */
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    {
      id: "documents",
      label: "Documents",
      icon: FileText,
      badge: summary?.metrics.totalDocuments,
    },
    { id: "upload", label: "Upload Documents", icon: UploadCloud },
    {
      id: "queue",
      label: "Processing Queue",
      icon: Cpu,
      badge: jobsList.length,
    },
    {
      id: "invoices",
      label: "Invoice Records",
      icon: Receipt,
      badge: summary?.metrics.totalInvoices,
    },
    {
      id: "validation",
      label: "Validation Center",
      icon: ShieldAlert,
      badge: summary?.metrics.validationIssues,
    },
    {
      id: "cross-verification",
      label: "Cross Verification",
      icon: GitCompare,
    },
    { id: "search", label: "Document Search", icon: Search },
    { id: "analytics", label: "Analytics & Reports", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  // Filtered & sorted documents for Document Library
  const filteredDocuments = documentsList
    .filter((d) => {
      if (docSearch) {
        const q = docSearch.toLowerCase();
        const matchName = d.filename.toLowerCase().includes(q);
        const matchInv = (d.invoice?.invoiceNumber || "")
          .toLowerCase()
          .includes(q);
        const matchSup = (d.invoice?.supplierName || "")
          .toLowerCase()
          .includes(q);
        if (!matchName && !matchInv && !matchSup) return false;
      }
      if (docFormatFilter !== "ALL" && d.fileType !== docFormatFilter)
        return false;
      if (docStatusFilter !== "ALL" && d.processingStatus !== docStatusFilter)
        return false;
      if (docValFilter !== "ALL" && d.validationStatus !== docValFilter)
        return false;
      return true;
    })
    .sort((a, b) => {
      const dir = docSortDir === "asc" ? 1 : -1;
      if (docSortBy === "filename")
        return a.filename.localeCompare(b.filename) * dir;
      if (docSortBy === "fileSize") return (a.fileSize - b.fileSize) * dir;
      if (docSortBy === "pageCount") return (a.pageCount - b.pageCount) * dir;
      return (
        (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) *
        dir
      );
    });

  const DOCS_PER_PAGE = 8;
  const totalDocPages = Math.max(
    1,
    Math.ceil(filteredDocuments.length / DOCS_PER_PAGE)
  );
  const paginatedDocs = filteredDocuments.slice(
    (docPage - 1) * DOCS_PER_PAGE,
    docPage * DOCS_PER_PAGE
  );

  const toggleSort = (col: string) => {
    if (docSortBy === col) {
      setDocSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setDocSortBy(col);
      setDocSortDir("desc");
    }
  };

  return (
    <div
      className={`min-h-screen flex bg-transparent text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 transition-colors`}
    >
      {/* =================================================================
          SIDEBAR NAVIGATION
         ================================================================= */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[min(18rem,calc(100vw-2rem))] bg-white/95 backdrop-blur-xl dark:bg-[#111827]/95 border-r border-slate-200/80 dark:border-slate-800 flex flex-col transition-transform lg:translate-x-0 lg:static ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-bold shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="max-w-[165px] break-words text-[11px] font-bold tracking-tight leading-tight text-slate-900 dark:text-white">
                FinSight Intelligence
              </div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mt-0.5">
                Doc Intelligence
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Enterprise Audit Platform
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeNav === item.id ||
              (activeNav === "document-detail" && item.id === "documents");
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveNav(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                  isActive
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-semibold shadow-lg shadow-indigo-500/20"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono rounded-full ${
                      isActive
                        ? "bg-indigo-800 text-white"
                        : item.id === "validation"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Pipeline Status Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Pipeline Status</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-mono text-[11px] font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Online
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            PostgreSQL + ExactDecimal + Celery
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* =================================================================
          MAIN CONTENT AREA
         ================================================================= */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP NAVIGATION BAR */}
        <header className="min-h-16 bg-white/80 dark:bg-[#111827]/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 shadow-[0_1px_12px_rgba(15,23,42,0.03)]">
          {/* Left: Mobile Menu + Breadcrumbs */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>FinSight Enterprise</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-slate-900 dark:text-white capitalize">
                {activeNav.replace("-", " ")}
              </span>
            </div>
          </div>

          {/* Center: Global Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveNav("search");
            }}
            className="order-3 sm:order-none w-full sm:w-auto flex-1 max-w-md relative"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="Global search invoices, suppliers, amounts (Press Enter)..."
              className="w-full pl-9 pr-4 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </form>

          {/* Right: Quick Upload + Dark Mode + Notifications + User Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              onClick={() => setActiveNav("upload")}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Quick Upload
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Toggle Dark Mode"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 relative transition"
                title="Validation Alerts"
              >
                <Bell className="w-4 h-4" />
                {(summary?.metrics.validationIssues || 0) > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="text-xs font-bold">
                      Validation Alerts ({summary?.metrics.validationIssues || 0})
                    </span>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveNav("validation");
                      }}
                      className="text-[11px] text-indigo-600 hover:underline"
                    >
                      Open Validation Center
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {(summary?.latestValidationIssues || [])
                      .slice(0, 4)
                      .map((iss) => (
                        <button
                          key={iss.id}
                          onClick={() => {
                            setNotifOpen(false);
                            openDocumentDetails(iss.documentId);
                          }}
                          className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-xs space-y-0.5"
                        >
                          <div className="font-mono font-semibold text-amber-600">
                            {iss.issueType}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 line-clamp-1">
                            {iss.description}
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold">
                  {currentUser.name.charAt(0)}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-semibold leading-none">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 uppercase mt-0.5">
                    {currentUser.role}
                  </div>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg p-3 z-50 space-y-2 text-xs">
                  <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {currentUser.name}
                    </div>
                    <div className="font-mono text-slate-500">
                      {currentUser.email}
                    </div>
                    <div className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {currentUser.organization}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setCurrentUser({
                        name: "Dipto Howlader Prethul",
                        email: "elena.rostova@finsight.ai",
                        role: "admin",
                        organization: "FinSight Enterprise Audit Corp",
                      });
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                    Switch to Dipto Howlader Prethul (Admin)
                  </button>
                  <button
                    onClick={() => {
                      setCurrentUser({
                        name: "Marcus Vance",
                        email: "marcus.vance@finsight.ai",
                        role: "auditor",
                        organization: "FinSight Enterprise Audit Corp",
                      });
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Switch to Marcus Vance (Auditor)
                  </button>
                  <button
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-rose-600"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign In / Register Custom Auditor
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* =================================================================
            PAGE BODY ROUTER
           ================================================================= */}
        <main className="flex-1 p-3 sm:p-6 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          {/* ---------------------------------------------------------------
              VIEW 1: DASHBOARD
             --------------------------------------------------------------- */}
          {activeNav === "dashboard" && (
            <div className="space-y-6">
              {/* Top Welcome & Dataset Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Financial Document Intelligence Overview
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Real-time PostgreSQL telemetry across OCR extraction, Gemini
                    Structured Outputs, and ExactDecimal financial validation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {summary && summary.metrics.totalDocuments > 0 ? (
                    <button
                      onClick={() => handleToggleDatasetState("clear_all")}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      Test Empty Database State
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        handleToggleDatasetState("seed_sample_data")
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition"
                    >
                      Load Enterprise Sample Dataset
                    </button>
                  )}
                  <button
                    onClick={() => setActiveNav("upload")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
                  >
                    <UploadCloud className="w-4 h-4" />
                    Upload Documents
                  </button>
                </div>
              </div>

              {/* Empty State when Database has 0 Documents */}
              {summary && summary.metrics.totalDocuments === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center max-w-2xl mx-auto space-y-4 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                    <FolderOpen className="w-7 h-7" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    No Documents in PostgreSQL Ledger Yet
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    The database is currently empty. Upload PDF, JPG, PNG, TIFF,
                    XLSX, or CSV invoices to trigger the OCR & AI extraction
                    pipeline, or load our 7-document benchmark dataset to explore
                    validation issues, duplicate detection, and PDF-to-Excel
                    cross-verification.
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => setActiveNav("upload")}
                      className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition"
                    >
                      Upload New Documents
                    </button>
                    <button
                      onClick={() =>
                        handleToggleDatasetState("seed_sample_data")
                      }
                      className="px-5 py-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                    >
                      Load 7 Sample Benchmark Documents
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* 7 Real Database-Driven KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Total Documents
                      </div>
                      <div className="text-2xl font-bold font-mono mt-1">
                        {summary?.metrics.totalDocuments ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Successfully Processed
                      </div>
                      <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
                        {summary?.metrics.successfullyProcessed ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">Processing</div>
                      <div className="text-2xl font-bold font-mono text-indigo-600 mt-1">
                        {summary?.metrics.processing ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Failed Documents
                      </div>
                      <div className="text-2xl font-bold font-mono text-rose-600 mt-1">
                        {summary?.metrics.failedDocuments ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Total Invoices
                      </div>
                      <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                        {summary?.metrics.totalInvoices ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Validation Issues
                      </div>
                      <div className="text-2xl font-bold font-mono text-amber-600 mt-1">
                        {summary?.metrics.validationIssues ?? 0}
                      </div>
                    </div>
                    <div className="surface-card bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="text-xs text-slate-500">
                        Duplicate Docs
                      </div>
                      <div className="text-2xl font-bold font-mono text-rose-600 mt-1">
                        {summary?.metrics.duplicateDocuments ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Charts Row: Document Processing by Format + Validation & Status Breakdown */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Document Processing Chart */}
                    <div className="surface-card lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            Document Processing & Validation by File Format
                          </h3>
                          <p className="text-xs text-slate-500">
                            Distribution across PDF, XLSX, CSV, JPG, PNG, and
                            TIFF pipelines
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] font-mono">
                          <span className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                            Clean
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                            Review Req
                          </span>
                        </div>
                      </div>

                      <div className="space-y-3 pt-2">
                        {(summary?.charts.byFormat || []).map((f) => {
                          const maxTotal = Math.max(
                            1,
                            ...(summary?.charts.byFormat.map((x) => x.total) || [
                              1,
                            ])
                          );
                          const validPct = (f.valid / maxTotal) * 100;
                          const issuesPct = (f.issues / maxTotal) * 100;
                          return (
                            <div key={f.format} className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-mono">
                                <span className="font-bold text-slate-700 dark:text-slate-200">
                                  {f.format}
                                </span>
                                <span className="text-slate-500">
                                  {f.total} doc(s) ({f.valid} valid, {f.issues}{" "}
                                  flagged)
                                </span>
                              </div>
                              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                                <div
                                  style={{ width: `${validPct}%` }}
                                  className="bg-emerald-500 h-full transition-all"
                                />
                                <div
                                  style={{ width: `${issuesPct}%` }}
                                  className="bg-amber-500 h-full transition-all"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Success & Failure / Exception Breakdown Chart */}
                    <div className="surface-card lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Pipeline Disposition & Exception Breakdown
                        </h3>
                        <p className="text-xs text-slate-500">
                          Deterministic ExactDecimal audit rule triggers
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {(summary?.charts.statusBreakdown || []).map((st) => (
                          <div
                            key={st.name}
                            className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: st.color }}
                              />
                              <span className="text-xs font-medium">
                                {st.name}
                              </span>
                            </div>
                            <span className="text-sm font-bold font-mono">
                              {st.count}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-semibold text-slate-500">
                          Detected Exception Categories
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(summary?.charts.issueDistribution || []).map(
                            (idist) => (
                              <span
                                key={idist.type}
                                className="px-2 py-1 rounded text-[11px] font-mono bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800"
                              >
                                {idist.type}: {idist.count}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Recent Uploads + Recent Processing Activity + Latest Validation Issues */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Recent Uploads */}
                    <div className="surface-card lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">Recent Uploads</h3>
                        <button
                          onClick={() => setActiveNav("documents")}
                          className="text-xs text-indigo-600 hover:underline"
                        >
                          View All
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(summary?.recentUploads || []).slice(0, 5).map((doc) => (
                          <div
                            key={doc.id}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <button
                                onClick={() => openDocumentDetails(doc.id)}
                                className="font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 truncate block"
                              >
                                {doc.filename}
                              </button>
                              <span className="text-[11px] font-mono text-slate-400">
                                {doc.fileType} • {formatBytes(doc.fileSize)} •{" "}
                                {doc.pageCount}p
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono shrink-0 ${
                                doc.validationStatus === "valid"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                            >
                              {doc.processingStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Recent Processing Activity */}
                    <div className="surface-card lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">
                          Processing Activity
                        </h3>
                        <button
                          onClick={() => setActiveNav("queue")}
                          className="text-xs text-indigo-600 hover:underline"
                        >
                          Queue
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {(summary?.recentActivity || [])
                          .slice(0, 5)
                          .map((job) => (
                            <div
                              key={job.id}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between font-mono">
                                <span className="font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                                  Job #{job.id}
                                </span>
                                <span className="text-emerald-600">
                                  {job.progress}%
                                </span>
                              </div>
                              <div className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {job.filename}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Latest Validation Issues */}
                    <div className="surface-card lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">
                          Latest Validation Issues
                        </h3>
                        <button
                          onClick={() => setActiveNav("validation")}
                          className="text-xs text-indigo-600 hover:underline"
                        >
                          Resolve All
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {(summary?.latestValidationIssues || [])
                          .slice(0, 4)
                          .map((iss) => (
                            <div
                              key={iss.id}
                              onClick={() => openDocumentDetails(iss.documentId)}
                              className="p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 text-xs space-y-1 cursor-pointer hover:border-amber-400 transition"
                            >
                              <div className="flex items-center justify-between font-mono">
                                <span className="font-bold uppercase text-rose-600 dark:text-rose-400">
                                  [{iss.severity}] {iss.issueType}
                                </span>
                                <span className="text-slate-400">
                                  {iss.fieldName}
                                </span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 line-clamp-2">
                                {iss.description}
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------
              VIEW 2: DOCUMENT LIBRARY PAGE
             --------------------------------------------------------------- */}
          {activeNav === "documents" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    Document Library
                  </h1>
                  <p className="text-xs text-slate-500">
                    Search, filter, sort, preview, download, and reprocess
                    ingested business documents.
                  </p>
                </div>
                <button
                  onClick={() => setActiveNav("upload")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <Plus className="w-4 h-4" />
                  Upload Documents
                </button>
              </div>

              {/* Filter & Search Bar */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => {
                      setDocSearch(e.target.value);
                      setDocPage(1);
                    }}
                    placeholder="Filter by document name, invoice #, supplier..."
                    className="w-full sm:w-64 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <select
                    value={docFormatFilter}
                    onChange={(e) => {
                      setDocFormatFilter(e.target.value);
                      setDocPage(1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                  >
                    <option value="ALL">All Formats</option>
                    {ALLOWED_EXTENSIONS.map((ext) => (
                      <option key={ext} value={ext}>
                        {ext}
                      </option>
                    ))}
                  </select>
                  <select
                    value={docStatusFilter}
                    onChange={(e) => {
                      setDocStatusFilter(e.target.value);
                      setDocPage(1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="ALL">All Processing Statuses</option>
                    <option value="completed">completed</option>
                    <option value="review_required">review_required</option>
                    <option value="processing">processing</option>
                    <option value="failed">failed</option>
                  </select>
                  <select
                    value={docValFilter}
                    onChange={(e) => {
                      setDocValFilter(e.target.value);
                      setDocPage(1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="ALL">All Validation Statuses</option>
                    <option value="valid">valid</option>
                    <option value="issues_found">issues_found</option>
                  </select>
                </div>

                <span className="text-xs font-mono text-slate-500">
                  {filteredDocuments.length} document(s)
                </span>
              </div>

              {/* Enterprise Table */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase tracking-wider">
                        <th className="py-3.5 px-4">
                          <button
                            onClick={() => toggleSort("filename")}
                            className="inline-flex items-center gap-1 font-bold hover:text-slate-900 dark:hover:text-white"
                          >
                            Document Name <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-3.5 px-4">File Format</th>
                        <th className="py-3.5 px-4">
                          <button
                            onClick={() => toggleSort("createdAt")}
                            className="inline-flex items-center gap-1 font-bold hover:text-slate-900 dark:hover:text-white"
                          >
                            Upload Date <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-3.5 px-4 font-mono">
                          <button
                            onClick={() => toggleSort("fileSize")}
                            className="inline-flex items-center gap-1 font-bold hover:text-slate-900 dark:hover:text-white"
                          >
                            File Size <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-3.5 px-4 font-mono">
                          <button
                            onClick={() => toggleSort("pageCount")}
                            className="inline-flex items-center gap-1 font-bold hover:text-slate-900 dark:hover:text-white"
                          >
                            Page Count <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-3.5 px-4">Processing Status</th>
                        <th className="py-3.5 px-4">Validation Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {paginatedDocs.map((doc) => (
                        <tr
                          key={doc.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                        >
                          <td className="py-3.5 px-4">
                            <button
                              onClick={() => openDocumentDetails(doc.id)}
                              className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline text-left block"
                            >
                              {doc.filename}
                            </button>
                            <div className="text-[11px] font-mono text-slate-400">
                              Inv: {doc.invoice?.invoiceNumber || "N/A"} •{" "}
                              {doc.invoice?.supplierName || "Unknown Supplier"}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800">
                              {doc.fileType}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                            {new Date(doc.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {formatBytes(doc.fileSize)}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {doc.pageCount}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium ${
                                doc.processingStatus === "completed"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : doc.processingStatus === "review_required"
                                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                              }`}
                            >
                              {doc.processingStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {doc.validationStatus === "valid" ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-mono font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> valid
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-mono font-semibold">
                                <AlertTriangle className="w-3.5 h-3.5" />{" "}
                                issues_found ({doc.openIssuesCount || 0})
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => openDocumentDetails(doc.id)}
                                className="px-2.5 py-1 rounded bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-300 font-semibold hover:bg-indigo-100 transition"
                                title="Preview & Edit Extracted Data"
                              >
                                Inspect
                              </button>
                              <button
                                onClick={() => handleReprocessDocument(doc.id)}
                                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                                title="Reprocess Document"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteDocument(doc.id)}
                                className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600"
                                title="Delete Document"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-mono">
                    Page {docPage} of {totalDocPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={docPage <= 1}
                      onClick={() => setDocPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      disabled={docPage >= totalDocPages}
                      onClick={() =>
                        setDocPage((p) => Math.min(totalDocPages, p + 1))
                      }
                      className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              VIEW 3: DOCUMENT UPLOAD PAGE
             --------------------------------------------------------------- */}
          {activeNav === "upload" && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  Upload Business Documents
                </h1>
                <p className="text-xs text-slate-500">
                  Supported formats: PDF (Digital & Scanned up to 1,000 pages),
                  JPG, JPEG, PNG, TIFF, XLSX, XLS, CSV. Max file size: 50 MB.
                </p>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files) {
                    validateAndStageFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-indigo-300 dark:border-indigo-800/80 hover:border-indigo-500 bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-10 text-center cursor-pointer transition space-y-3 shadow-sm hover:shadow-md"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.tiff,.xlsx,.xls,.csv"
                  onChange={(e) => {
                    if (e.target.files) validateAndStageFiles(e.target.files);
                  }}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Drag & drop invoice files here, or click to browse
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 pt-1 max-w-md mx-auto">
                  {ALLOWED_EXTENSIONS.map((ext) => (
                    <span
                      key={ext}
                      className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      .{ext.toLowerCase()}
                    </span>
                  ))}
                </div>
              </div>

              {/* Feedback Messages */}
              {uploadError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <span>{uploadSuccess}</span>
                  <button
                    onClick={() => setActiveNav("documents")}
                    className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold"
                  >
                    Open Document Library
                  </button>
                </div>
              )}

              {/* Staged Files Queue */}
              {stagedFiles.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">
                      Staged Batch Upload Queue ({stagedFiles.length} file
                      {stagedFiles.length === 1 ? "" : "s"})
                    </h3>
                    <button
                      onClick={() => setStagedFiles([])}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Clear Queue
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stagedFiles.map((f, i) => (
                      <div
                        key={i}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <FileText className="w-4 h-4 text-indigo-600" />
                          <div>
                            <div className="font-semibold">{f.name}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {formatBytes(f.size)} •{" "}
                              {f.name.split(".").pop()?.toUpperCase()}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setStagedFiles((prev) =>
                              prev.filter((_, idx) => idx !== i)
                            )
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {uploadProgress > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono">
                        <span>Pipeline Execution Progress</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${uploadProgress}%` }}
                          className="h-full bg-indigo-600 transition-all"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      onClick={handleBatchUpload}
                      disabled={uploading}
                      className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition disabled:opacity-50"
                    >
                      {uploading
                        ? "Uploading & Running Pipeline..."
                        : `Start Batch Upload (${stagedFiles.length})`}
                    </button>
                  </div>
                </div>
              )}

              {/* Instant Sample Test Fixtures */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Instant Sample Invoice Generators (One-Click Live Pipeline Test)
                </h3>
                <p className="text-xs text-slate-500">
                  Click any preset below to generate a real document buffer and
                  send it through{" "}
                  <code className="font-mono">POST /api/v1/documents/upload</code>
                  :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <button
                    disabled={uploading}
                    onClick={() =>
                      handleQuickTemplateUpload({
                        filename: "INV-2026-0410_Quantum_Cloud_Valid.pdf",
                        content: `INVOICE\nInvoice Number: INV-2026-0410\nInvoice Date: 2026-03-01\nSupplier Name: Quantum Cloud Systems Inc.\nCustomer Name: Global Horizon Financial Ltd.\nCurrency: USD\nRow 1 | Description: Enterprise Vector DB Node | Quantity: 3 | Unit Price: 2000.00 | Amount: 6000.00\nSubtotal: 6000.00\nTax: 480.00\nTotal: 6480.00`,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-left space-y-1 transition"
                  >
                    <div className="text-xs font-bold text-emerald-600">
                      + Clean Digital PDF Invoice
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      INV-2026-0410 ($6,480.00 USD)
                    </div>
                  </button>

                  <button
                    disabled={uploading}
                    onClick={() =>
                      handleQuickTemplateUpload({
                        filename: "INV-2026-0499_Math_Error_Scanned.pdf",
                        content: `SCANNED INVOICE\nInvoice Number: INV-2026-0499\nInvoice Date: 2026-03-02\nSupplier Name: Atlas Freight & Customs LLC\nCustomer Name: Global Horizon Financial Ltd.\nCurrency: USD\nRow 1 | Description: Container Freight | Quantity: 2 | Unit Price: 1500.00 | Amount: 3000.00\nSubtotal: 3000.00\nTax: 240.00\nTotal: 3990.00`,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-left space-y-1 transition"
                  >
                    <div className="text-xs font-bold text-amber-600">
                      + Math Mismatch Invoice PDF
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Triggers subtotal_tax_mismatch
                    </div>
                  </button>

                  <button
                    disabled={uploading}
                    onClick={() =>
                      handleQuickTemplateUpload({
                        filename: "INV-2026-0041_Duplicate_Submission.csv",
                        content: `description,quantity,unit_price,amount\nInvoice Number: INV-2026-0041\nInvoice Date: 2026-02-14\nSupplier Name: Apex Cloud Services Inc.\nCurrency: USD\nSubtotal: 14800.00\nTax: 1184.00\nTotal: 15984.00`,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-rose-500 text-left space-y-1 transition"
                  >
                    <div className="text-xs font-bold text-rose-600">
                      + Duplicate Invoice CSV
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Triggers duplicate_invoice rule
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              VIEW 4: PROCESSING QUEUE (REDIS + CELERY)
             --------------------------------------------------------------- */}
          {activeNav === "queue" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    Redis & Celery Background Processing Queue
                  </h1>
                  <p className="text-xs text-slate-500">
                    Asynchronous document pipeline with 25-page controlled
                    batching (up to 1,000 pages/doc), exponential backoff, and
                    duplicate job protection.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Total Jobs Run</div>
                  <div className="text-2xl font-bold font-mono mt-1">
                    {jobsList.length}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">
                    Batch Size Config
                  </div>
                  <div className="text-2xl font-bold font-mono text-indigo-600 mt-1">
                    25 pages
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">
                    Max Multipage Support
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
                    1,000 pages
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Retry Policy</div>
                  <div className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200 mt-2">
                    Exponential Backoff (3x)
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase">
                      <th className="py-3 px-4">Job ID</th>
                      <th className="py-3 px-4">Document</th>
                      <th className="py-3 px-4">Pipeline Stage</th>
                      <th className="py-3 px-4 font-mono">Batch Progress</th>
                      <th className="py-3 px-4 font-mono">Retries</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {jobsList.map((job) => (
                      <tr key={job.id}>
                        <td className="py-3 px-4 font-mono font-bold">
                          #{job.id}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => openDocumentDetails(job.documentId)}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            {job.filename}
                          </button>
                          <div className="text-[11px] font-mono text-slate-400">
                            Worker:{" "}
                            {job.batchInfo?.worker_node ||
                              "celery-worker-01@finsight"}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {job.currentStage}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div className="w-32 space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>
                                {job.batchInfo?.processed_pages || job.pageCount}
                                /{job.batchInfo?.total_pages || job.pageCount}p
                              </span>
                              <span>{job.progress}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                style={{ width: `${job.progress}%` }}
                                className="h-full bg-emerald-500"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {job.retryCount}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            {job.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() =>
                              handleReprocessDocument(job.documentId)
                            }
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                          >
                            Re-Queue Job
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              VIEW 5: INVOICE RECORDS LEDGER
             --------------------------------------------------------------- */}
          {activeNav === "invoices" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  Extracted Invoice Records Ledger
                </h1>
                <p className="text-xs text-slate-500">
                  Structured financial records extracted via Gemini JSON Schema
                  and verified by ExactDecimal arithmetic.
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase">
                        <th className="py-3.5 px-4 font-mono">Invoice #</th>
                        <th className="py-3.5 px-4">Supplier Name</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4 font-mono">Date</th>
                        <th className="py-3.5 px-4 font-mono text-right">
                          Subtotal
                        </th>
                        <th className="py-3.5 px-4 font-mono text-right">
                          Tax
                        </th>
                        <th className="py-3.5 px-4 font-mono text-right">
                          Total
                        </th>
                        <th className="py-3.5 px-4 font-mono">Conf %</th>
                        <th className="py-3.5 px-4">Review Status</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {invoicesList.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {inv.invoiceNumber || "MISSING"}
                            {inv.isDuplicate && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                DUPLICATE
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-medium">
                            {inv.supplierName || "NULL"}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500">
                            {inv.customerName || "NULL"}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {inv.invoiceDate || (
                              <span className="text-rose-500">MISSING</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-right">
                            {inv.currency} {inv.subtotal || "0.00"}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-right">
                            {inv.currency} {inv.tax || "0.00"}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-right">
                            {inv.currency} {inv.total || "0.00"}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {Math.round(
                              (inv.confidenceData?.overall || 0.95) * 100
                            )}
                            %
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                                inv.reviewStatus === "approved"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                            >
                              {inv.reviewStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() =>
                                openDocumentDetails(inv.documentId)
                              }
                              className="px-3 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold"
                            >
                              Edit & Verify
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              VIEW 6: TWO-COLUMN DOCUMENT DETAILS INSPECTOR
             --------------------------------------------------------------- */}
          {activeNav === "document-detail" && selectedDocId && (
            <DocumentDetailsView
              documentId={selectedDocId}
              currentUserEmail={currentUser.email}
              onBack={() => setActiveNav("documents")}
              onDataUpdated={fetchAllCoreData}
            />
          )}

          {/* ---------------------------------------------------------------
              VIEW 7: VALIDATION CENTER
             --------------------------------------------------------------- */}
          {activeNav === "validation" && (
            <ValidationCenterView
              currentUserEmail={currentUser.email}
              onInspectDocument={openDocumentDetails}
              onDataUpdated={fetchAllCoreData}
            />
          )}

          {/* ---------------------------------------------------------------
              VIEW 8: CROSS-DOCUMENT VERIFICATION
             --------------------------------------------------------------- */}
          {activeNav === "cross-verification" && (
            <CrossVerificationView
              documentsList={documentsList}
              onDataUpdated={fetchAllCoreData}
            />
          )}

          {/* ---------------------------------------------------------------
              VIEW 9: DOCUMENT SEARCH ENGINE
             --------------------------------------------------------------- */}
          {activeNav === "search" && (
            <DocumentSearchView
              initialQuery={globalSearchQuery}
              onInspectDocument={openDocumentDetails}
            />
          )}

          {/* ---------------------------------------------------------------
              VIEW 10: ANALYTICS & EVALUATION REPORTS
             --------------------------------------------------------------- */}
          {activeNav === "analytics" && (
            <AnalyticsReportsView onInspectDocument={openDocumentDetails} />
          )}

          {/* ---------------------------------------------------------------
              VIEW 11: SETTINGS & API INTEGRATIONS
             --------------------------------------------------------------- */}
          {activeNav === "settings" && <SettingsView />}
        </main>
      </div>

      {/* =================================================================
          SUPABASE AUTHENTICATION & ROLE MODAL
         ================================================================= */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Enterprise Auditor Authentication
              </h3>
              <button
                onClick={() => setAuthModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Sign in or register an auditor identity. All manual field
              corrections and validation resolutions are attributed to this
              account in PostgreSQL <code className="font-mono">audit_logs</code>{" "}
              and <code className="font-mono">correction_history</code>.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Full Name & Credentials
                </label>
                <input
                  type="text"
                  value={authNameInput}
                  onChange={(e) => setAuthNameInput(e.target.value)}
                  placeholder="e.g. David Chen, CFA"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Enterprise Email
                </label>
                <input
                  type="email"
                  value={authEmailInput}
                  onChange={(e) => setAuthEmailInput(e.target.value)}
                  placeholder="david.chen@finsight.ai"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAuthModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (authEmailInput.trim()) {
                    setCurrentUser({
                      name: authNameInput.trim() || "Enterprise Auditor",
                      email: authEmailInput.trim(),
                      role: "auditor",
                      organization: "FinSight Enterprise Audit Corp",
                    });
                    setAuthModalOpen(false);
                  }
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
              >
                Authenticate Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
