import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  validationIssues,
  invoices,
  documents,
  correctionHistory,
  auditLogs,
} from "@/db/schema";
import { eq } from "drizzle-orm";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const issueId = Number(id);

  const [issue] = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.id, issueId));

  if (!issue) {
    return NextResponse.json(
      { error: "Validation issue not found" },
      { status: 404 }
    );
  }

  const body = await req.json();
  const resolutionStatus = body.resolutionStatus || "resolved"; // resolved | ignored | open
  const resolvedBy = body.resolvedBy || "elena.rostova@finsight.ai";
  const correctedValue = body.correctedValue;

  // If a correctedValue is supplied and linked to an invoice field, update the invoice & log correctionHistory
  if (
    correctedValue !== undefined &&
    issue.invoiceId &&
    ["subtotal", "tax", "total", "invoice_number", "invoice_date", "supplier_name", "currency"].includes(
      issue.fieldName
    )
  ) {
    const [inv] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, issue.invoiceId));

    if (inv) {
      const colMap: Record<string, keyof typeof inv> = {
        subtotal: "subtotal",
        tax: "tax",
        total: "total",
        invoice_number: "invoiceNumber",
        invoice_date: "invoiceDate",
        supplier_name: "supplierName",
        currency: "currency",
      };
      const colKey = colMap[issue.fieldName];
      if (colKey) {
        const prevVal = inv[colKey] ? String(inv[colKey]) : null;
        await db
          .update(invoices)
          .set({
            [colKey]: String(correctedValue),
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, inv.id));

        await db.insert(correctionHistory).values({
          invoiceId: inv.id,
          documentId: issue.documentId,
          fieldName: issue.fieldName,
          previousValue: prevVal,
          correctedValue: String(correctedValue),
          correctedBy: resolvedBy,
          reason:
            body.reason ||
            `Resolved validation issue #${issue.id} (${issue.issueType})`,
        });
      }
    }
  }

  const [updatedIssue] = await db
    .update(validationIssues)
    .set({
      resolutionStatus,
      resolvedBy: resolutionStatus === "open" ? null : resolvedBy,
      resolvedAt: resolutionStatus === "open" ? null : new Date(),
    })
    .where(eq(validationIssues.id, issueId))
    .returning();

  // Check if all issues for this document are now resolved/ignored
  const docIssues = await db
    .select()
    .from(validationIssues)
    .where(eq(validationIssues.documentId, issue.documentId));

  const stillOpen = docIssues.filter((i) => i.resolutionStatus === "open");

  if (stillOpen.length === 0) {
    await db
      .update(documents)
      .set({
        processingStatus: "completed",
        validationStatus: "valid",
        updatedAt: new Date(),
      })
      .where(eq(documents.id, issue.documentId));

    if (issue.invoiceId) {
      await db
        .update(invoices)
        .set({
          reviewStatus: "approved",
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, issue.invoiceId));
    }
  }

  await db.insert(auditLogs).values({
    userEmail: resolvedBy,
    userRole: "auditor",
    action: `VALIDATION_ISSUE_${resolutionStatus.toUpperCase()}`,
    entityType: "validation_issue",
    entityId: String(issueId),
    details: {
      issueType: issue.issueType,
      fieldName: issue.fieldName,
      correctedValue: correctedValue ?? null,
    },
  });

  return NextResponse.json({
    issue: updatedIssue,
    remainingOpenForDocument: stillOpen.length,
  });
}
