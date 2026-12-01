import { NextRequest, NextResponse } from "next/server";
import { ingestAndProcessDocument } from "@/lib/pipeline-service";

const ALLOWED_EXTENSIONS = new Set([
  "PDF",
  "JPG",
  "JPEG",
  "PNG",
  "TIFF",
  "XLSX",
  "XLS",
  "CSV",
]);
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const uploadedResults = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const files = formData.getAll("files");
      const singleFile = formData.get("file");
      const allFiles = [...files, ...(singleFile ? [singleFile] : [])].filter(
        (f): f is File => f instanceof File
      );

      if (allFiles.length === 0) {
        return NextResponse.json(
          { error: "No file provided in multipart upload." },
          { status: 400 }
        );
      }

      for (const file of allFiles) {
        const ext = file.name.split(".").pop()?.toUpperCase() || "";
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          return NextResponse.json(
            {
              error: `Unsupported file format '.${ext}'. Supported formats: PDF, JPG, JPEG, PNG, TIFF, XLSX, XLS, CSV.`,
            },
            { status: 400 }
          );
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          return NextResponse.json(
            {
              error: `File '${file.name}' exceeds maximum size limit of 50 MB.`,
            },
            { status: 413 }
          );
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const result = await ingestAndProcessDocument({
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          buffer,
        });
        uploadedResults.push(result);
      }
    } else {
      // JSON body upload (for synthetic template or programmatic API tests)
      const body = await req.json();
      const filename = body.filename || "Uploaded_Invoice.pdf";
      const ext = filename.split(".").pop()?.toUpperCase() || "PDF";
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          {
            error: `Unsupported file format '.${ext}'. Supported formats: PDF, JPG, JPEG, PNG, TIFF, XLSX, XLS, CSV.`,
          },
          { status: 400 }
        );
      }

      const content =
        body.content ||
        `INVOICE\nInvoice Number: ${body.invoice_number || "INV-2026-9001"}\nInvoice Date: ${body.invoice_date || "2026-03-01"}\nSupplier Name: ${body.supplier_name || "Enterprise Cloud Partner"}\nCustomer Name: ${body.customer_name || "Global Horizon Financial Ltd."}\nCurrency: ${body.currency || "USD"}\nSubtotal: ${body.subtotal || "5000.00"}\nTax: ${body.tax || "400.00"}\nTotal: ${body.total || "5400.00"}`;

      const buffer = Buffer.from(content, "utf8");
      const result = await ingestAndProcessDocument({
        filename,
        mimeType: body.mimeType || "application/pdf",
        buffer,
      });
      uploadedResults.push(result);
    }

    return NextResponse.json(
      {
        status: "processed",
        count: uploadedResults.length,
        document_id: uploadedResults[0]?.document.id,
        results: uploadedResults,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Upload API error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Internal error during document upload pipeline",
      },
      { status: 500 }
    );
  }
}
