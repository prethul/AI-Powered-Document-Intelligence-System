import { ExactDecimal, normalizeSupplierName } from "./decimal";

export type MatchStatus =
  | "matched"
  | "mismatched"
  | "missing_in_source"
  | "missing_in_target"
  | "needs_review";

export interface ComparableDocumentRecord {
  documentId: number;
  filename: string;
  fileType: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  subtotal: string | null;
  tax: string | null;
  total: string | null;
  currency: string | null;
  lineItems: Array<{
    description: string;
    quantity: string;
    unitPrice: string;
    amount: string;
  }>;
}

export interface FieldComparisonResult {
  fieldName: string;
  sourceValue: string | null;
  targetValue: string | null;
  matchStatus: MatchStatus;
  variance: string | null;
}

export function compareTwoDocuments(
  source: ComparableDocumentRecord,
  target: ComparableDocumentRecord,
  tolerance: string = "0.02"
): {
  overallStatus: "matched" | "mismatched" | "needs_review";
  matchScore: number;
  results: FieldComparisonResult[];
  summary: {
    matched_count: number;
    mismatched_count: number;
    missing_count: number;
    notes: string;
  };
} {
  const results: FieldComparisonResult[] = [];

  const compareStringField = (
    fieldName: string,
    srcVal: string | null,
    tgtVal: string | null,
    normalizeFn?: (v: string) => string
  ) => {
    const s = srcVal?.trim() || null;
    const t = tgtVal?.trim() || null;

    if (!s && !t) {
      results.push({
        fieldName,
        sourceValue: null,
        targetValue: null,
        matchStatus: "needs_review",
        variance: "Unavailable in both source and target",
      });
      return;
    }
    if (!s && t) {
      results.push({
        fieldName,
        sourceValue: null,
        targetValue: t,
        matchStatus: "missing_in_source",
        variance: "Present only in target document",
      });
      return;
    }
    if (s && !t) {
      results.push({
        fieldName,
        sourceValue: s,
        targetValue: null,
        matchStatus: "missing_in_target",
        variance: "Present only in source document",
      });
      return;
    }

    const sComp = normalizeFn ? normalizeFn(s!) : s!.toUpperCase();
    const tComp = normalizeFn ? normalizeFn(t!) : t!.toUpperCase();

    if (sComp === tComp) {
      results.push({
        fieldName,
        sourceValue: s,
        targetValue: t,
        matchStatus: "matched",
        variance: "Exact match",
      });
    } else if (sComp.includes(tComp) || tComp.includes(sComp)) {
      results.push({
        fieldName,
        sourceValue: s,
        targetValue: t,
        matchStatus: "needs_review",
        variance: "Partial lexical match",
      });
    } else {
      results.push({
        fieldName,
        sourceValue: s,
        targetValue: t,
        matchStatus: "mismatched",
        variance: `Discrepancy: '${s}' vs '${t}'`,
      });
    }
  };

  const compareDecimalField = (
    fieldName: string,
    srcVal: string | null,
    tgtVal: string | null
  ) => {
    const sValid = ExactDecimal.isValidNumberString(srcVal);
    const tValid = ExactDecimal.isValidNumberString(tgtVal);

    if (!sValid && !tValid) {
      results.push({
        fieldName,
        sourceValue: srcVal,
        targetValue: tgtVal,
        matchStatus: "needs_review",
        variance: "Non-numeric in both records",
      });
      return;
    }
    if (!sValid && tValid) {
      results.push({
        fieldName,
        sourceValue: null,
        targetValue: new ExactDecimal(tgtVal).toFixed(2),
        matchStatus: "missing_in_source",
        variance: "Missing in source",
      });
      return;
    }
    if (sValid && !tValid) {
      results.push({
        fieldName,
        sourceValue: new ExactDecimal(srcVal).toFixed(2),
        targetValue: null,
        matchStatus: "missing_in_target",
        variance: "Missing in target",
      });
      return;
    }

    const sDec = new ExactDecimal(srcVal);
    const tDec = new ExactDecimal(tgtVal);
    const diff = sDec.sub(tDec);

    if (sDec.equalsWithinTolerance(tDec, tolerance)) {
      results.push({
        fieldName,
        sourceValue: sDec.toFixed(2),
        targetValue: tDec.toFixed(2),
        matchStatus: "matched",
        variance: diff.isZero() ? "0.00" : `±${diff.abs().toFixed(2)} (Within tolerance)`,
      });
    } else {
      results.push({
        fieldName,
        sourceValue: sDec.toFixed(2),
        targetValue: tDec.toFixed(2),
        matchStatus: "mismatched",
        variance: `Delta: ${diff.isNegative() ? "" : "+"}${diff.toFixed(2)}`,
      });
    }
  };

  // 1. Invoice Number
  compareStringField("invoice_number", source.invoiceNumber, target.invoiceNumber);

  // 2. Invoice Date
  compareStringField("invoice_date", source.invoiceDate, target.invoiceDate);

  // 3. Supplier Name
  compareStringField(
    "supplier_name",
    source.supplierName,
    target.supplierName,
    normalizeSupplierName
  );

  // 4. Customer Name
  compareStringField(
    "customer_name",
    source.customerName,
    target.customerName,
    normalizeSupplierName
  );

  // 5. Currency
  compareStringField("currency", source.currency, target.currency);

  // 6. Subtotal
  compareDecimalField("subtotal", source.subtotal, target.subtotal);

  // 7. Tax
  compareDecimalField("tax", source.tax, target.tax);

  // 8. Total
  compareDecimalField("total", source.total, target.total);

  // 9. Line Items Comparison
  const srcCount = source.lineItems.length;
  const tgtCount = target.lineItems.length;
  const srcLineSum = source.lineItems.reduce(
    (acc, li) => acc.add(new ExactDecimal(li.amount)),
    new ExactDecimal("0.00")
  );
  const tgtLineSum = target.lineItems.reduce(
    (acc, li) => acc.add(new ExactDecimal(li.amount)),
    new ExactDecimal("0.00")
  );

  if (srcCount === 0 && tgtCount === 0) {
    results.push({
      fieldName: "line_items",
      sourceValue: "0 items",
      targetValue: "0 items",
      matchStatus: "needs_review",
      variance: "No itemized rows in either document",
    });
  } else if (srcCount === 0) {
    results.push({
      fieldName: "line_items",
      sourceValue: null,
      targetValue: `${tgtCount} items (Sum: ${tgtLineSum.toFixed(2)})`,
      matchStatus: "missing_in_source",
      variance: `Missing ${tgtCount} line items in source`,
    });
  } else if (tgtCount === 0) {
    results.push({
      fieldName: "line_items",
      sourceValue: `${srcCount} items (Sum: ${srcLineSum.toFixed(2)})`,
      targetValue: null,
      matchStatus: "missing_in_target",
      variance: `Missing ${srcCount} line items in target`,
    });
  } else if (
    srcCount === tgtCount &&
    srcLineSum.equalsWithinTolerance(tgtLineSum, tolerance)
  ) {
    results.push({
      fieldName: "line_items",
      sourceValue: `${srcCount} items (Sum: ${srcLineSum.toFixed(2)})`,
      targetValue: `${tgtCount} items (Sum: ${tgtLineSum.toFixed(2)})`,
      matchStatus: "matched",
      variance: "0.00",
    });
  } else {
    const delta = srcLineSum.sub(tgtLineSum);
    results.push({
      fieldName: "line_items",
      sourceValue: `${srcCount} items (Sum: ${srcLineSum.toFixed(2)})`,
      targetValue: `${tgtCount} items (Sum: ${tgtLineSum.toFixed(2)})`,
      matchStatus: "mismatched",
      variance: `Count ${srcCount} vs ${tgtCount} | Sum Delta: ${delta.toFixed(2)}`,
    });
  }

  const matchedCount = results.filter((r) => r.matchStatus === "matched").length;
  const mismatchedCount = results.filter(
    (r) => r.matchStatus === "mismatched"
  ).length;
  const missingCount = results.filter(
    (r) =>
      r.matchStatus === "missing_in_source" ||
      r.matchStatus === "missing_in_target"
  ).length;

  const matchScore = Number(((matchedCount / results.length) * 100).toFixed(1));
  const overallStatus: "matched" | "mismatched" | "needs_review" =
    mismatchedCount > 0
      ? "mismatched"
      : missingCount > 0
        ? "needs_review"
        : "matched";

  return {
    overallStatus,
    matchScore,
    results,
    summary: {
      matched_count: matchedCount,
      mismatched_count: mismatchedCount,
      missing_count: missingCount,
      notes: `Cross-verification completed between ${source.filename} (${source.fileType}) and ${target.filename} (${target.fileType}). ${matchedCount}/${results.length} fields matched.`,
    },
  };
}
