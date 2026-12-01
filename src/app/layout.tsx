import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinSight AI — Enterprise Document Intelligence & Financial Audit System",
  description:
    "AI-Powered Document Intelligence System with OCR, Gemini structured extraction, ExactDecimal Financial Validation, Cross-Document Verification, and Hybrid Vector Search.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
