/**
 * Deterministic Fixed-Point Decimal Arithmetic & Financial Validation Engine
 * Avoids IEEE-754 floating-point drift by scaling values to integer micro-units (10^4).
 */

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const FIFTY = BigInt(50);
const HUNDRED = BigInt(100);
const SCALE_VAL = BigInt(10000);

export class ExactDecimal {
  private readonly scaledValue: bigint; // Scaled by 10,000 (4 decimal places)
  private static readonly SCALE = SCALE_VAL;

  constructor(value: string | number | bigint | null | undefined) {
    if (value === null || value === undefined || value === "") {
      this.scaledValue = ZERO;
      return;
    }
    if (typeof value === "bigint") {
      this.scaledValue = value;
      return;
    }
    const clean = String(value)
      .replace(/[,$\s€£¥₹]/g, "")
      .trim();
    if (!clean || isNaN(Number(clean))) {
      this.scaledValue = ZERO;
      return;
    }
    const negative = clean.startsWith("-");
    const normalized = negative ? clean.slice(1) : clean;
    const [intPartRaw, fracPartRaw = ""] = normalized.split(".");
    const intPart = BigInt(intPartRaw || "0");
    const paddedFrac = (fracPartRaw + "0000").slice(0, 4);
    const fifthDigit = fracPartRaw.length >= 5 ? Number(fracPartRaw[4]) : 0;
    let fracBig = BigInt(paddedFrac);
    if (fifthDigit >= 5) {
      fracBig += ONE;
    }
    const combined = intPart * ExactDecimal.SCALE + fracBig;
    this.scaledValue = negative ? -combined : combined;
  }

  static isValidNumberString(val: string | null | undefined): boolean {
    if (val === null || val === undefined) return false;
    const clean = String(val)
      .replace(/[,$\s€£¥₹]/g, "")
      .trim();
    if (!clean) return false;
    return /^-?\d+(\.\d+)?$/.test(clean);
  }

  add(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.scaledValue + other.scaledValue);
  }

  sub(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.scaledValue - other.scaledValue);
  }

  mul(other: ExactDecimal): ExactDecimal {
    const product = this.scaledValue * other.scaledValue;
    // Half-up rounding on division by SCALE
    const half = ExactDecimal.SCALE / TWO;
    const adjusted = product >= ZERO ? product + half : product - half;
    return new ExactDecimal(adjusted / ExactDecimal.SCALE);
  }

  abs(): ExactDecimal {
    return new ExactDecimal(
      this.scaledValue < ZERO ? -this.scaledValue : this.scaledValue
    );
  }

  isNegative(): boolean {
    return this.scaledValue < ZERO;
  }

  isZero(): boolean {
    return this.scaledValue === ZERO;
  }

  lte(other: ExactDecimal): boolean {
    return this.scaledValue <= other.scaledValue;
  }

  equalsWithinTolerance(
    other: ExactDecimal,
    toleranceStr: string = "0.02"
  ): boolean {
    const diff = this.sub(other).abs();
    const tol = new ExactDecimal(toleranceStr);
    return diff.lte(tol);
  }

  toFixed(decimals: number = 2): string {
    const negative = this.scaledValue < ZERO;
    const absVal = negative ? -this.scaledValue : this.scaledValue;
    if (decimals === 2) {
      // Round from 4 decimal places to 2 decimal places
      const cents = (absVal + FIFTY) / HUNDRED;
      const intPart = cents / HUNDRED;
      const fracPart = (cents % HUNDRED).toString().padStart(2, "0");
      return `${negative ? "-" : ""}${intPart.toString()}.${fracPart}`;
    }
    const intPart = absVal / ExactDecimal.SCALE;
    const fracPart = (absVal % ExactDecimal.SCALE)
      .toString()
      .padStart(4, "0")
      .slice(0, decimals);
    return `${negative ? "-" : ""}${intPart.toString()}.${fracPart}`;
  }
}

export function normalizeSupplierName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|gmbh|plc|co|company)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

export interface LineItemInput {
  description: string;
  quantity: string | number;
  unitPrice: string | number;
  amount: string | number;
  sourcePage?: number;
  confidence?: number;
}

export interface ValidationInvoiceInput {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  subtotal: string | null;
  tax: string | null;
  discount?: string | null;
  shipping?: string | null;
  total: string | null;
  currency: string | null;
  lineItems: LineItemInput[];
  confidenceData?: {
    overall: number;
    fields: Record<string, number>;
    low_confidence_threshold?: number;
  };
}

export interface DetectedValidationIssue {
  issueType: string;
  severity: "critical" | "high" | "medium" | "low";
  description: string;
  fieldName: string;
  expectedValue: string | null;
  actualValue: string | null;
}

export interface ExistingInvoiceForDuplicateCheck {
  id: number;
  documentId: number;
  invoiceNumber: string | null;
  normalizedSupplier: string | null;
  invoiceDate: string | null;
  total: string | null;
}

const VALID_CURRENCIES = new Set([
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "JPY",
  "CHF",
  "INR",
  "SGD",
]);

export function validateInvoiceFinancially(
  input: ValidationInvoiceInput,
  existingInvoices: ExistingInvoiceForDuplicateCheck[] = [],
  currentDocumentId?: number,
  roundingTolerance: string = "0.02"
): {
  issues: DetectedValidationIssue[];
  isDuplicate: boolean;
  duplicateOfInvoiceId: number | null;
  reviewRequired: boolean;
} {
  const issues: DetectedValidationIssue[] = [];

  // 1. Missing supplier detection
  if (!input.supplierName || !input.supplierName.trim()) {
    issues.push({
      issueType: "missing_supplier",
      severity: "high",
      description:
        "Supplier / vendor name is missing from the extracted invoice record.",
      fieldName: "supplier_name",
      expectedValue: "Non-empty legal supplier name",
      actualValue: null,
    });
  }

  if (!input.customerName || !input.customerName.trim()) {
    issues.push({
      issueType: "missing_customer",
      severity: "medium",
      description: "Customer / bill-to name is missing from the invoice.",
      fieldName: "customer_name",
      expectedValue: "Non-empty customer name",
      actualValue: input.customerName,
    });
  }

  // 2. Missing invoice number detection
  if (!input.invoiceNumber || !input.invoiceNumber.trim()) {
    issues.push({
      issueType: "missing_invoice_number",
      severity: "high",
      description:
        "Invoice identifier is missing. Cannot index invoice without unique reference number.",
      fieldName: "invoice_number",
      expectedValue: "Alphanumeric Invoice ID",
      actualValue: null,
    });
  }

  // 3. Missing or invalid invoice date detection
  if (!input.invoiceDate || !input.invoiceDate.trim()) {
    issues.push({
      issueType: "missing_date",
      severity: "medium",
      description: "Invoice issue date could not be deterministically extracted.",
      fieldName: "invoice_date",
      expectedValue: "YYYY-MM-DD",
      actualValue: null,
    });
  } else {
    const parsedDate = Date.parse(input.invoiceDate);
    if (isNaN(parsedDate)) {
      issues.push({
        issueType: "invalid_date",
        severity: "medium",
        description: `Extracted invoice date '${input.invoiceDate}' is not a valid calendar date.`,
        fieldName: "invoice_date",
        expectedValue: "YYYY-MM-DD (Valid ISO Date)",
        actualValue: input.invoiceDate,
      });
    }
  }

  // 4. Currency consistency
  if (!input.currency || !input.currency.trim()) {
    issues.push({
      issueType: "currency_inconsistency",
      severity: "medium",
      description:
        "Currency code is missing. System never assumes default currency per audit governance rules.",
      fieldName: "currency",
      expectedValue: "ISO 4217 Currency (e.g., USD, EUR, GBP)",
      actualValue: null,
    });
  } else if (!VALID_CURRENCIES.has(input.currency.toUpperCase().trim())) {
    issues.push({
      issueType: "currency_inconsistency",
      severity: "low",
      description: `Unrecognized or non-standard ISO 4217 currency code '${input.currency}'.`,
      fieldName: "currency",
      expectedValue: "Standard ISO 4217 Code",
      actualValue: input.currency,
    });
  }

  // 5. Numeric validation & Exact Decimal calculation checks
  const hasSubtotal = ExactDecimal.isValidNumberString(input.subtotal);
  const hasTotal = ExactDecimal.isValidNumberString(input.total);
  const hasTax = ExactDecimal.isValidNumberString(input.tax);

  if (!hasSubtotal) {
    issues.push({
      issueType: input.subtotal == null || input.subtotal.trim() === ""
        ? "missing_required_field"
        : "invalid_numeric_value",
      severity: "critical",
      description: input.subtotal == null || input.subtotal.trim() === ""
        ? "Invoice subtotal is missing."
        : "Invoice subtotal is not a valid decimal amount.",
      fieldName: "subtotal",
      expectedValue: "Numeric decimal value",
      actualValue: input.subtotal,
    });
  }

  if (!hasTax) {
    issues.push({
      issueType: input.tax == null || input.tax.trim() === ""
        ? "missing_required_field"
        : "invalid_numeric_value",
      severity: "high",
      description: input.tax == null || input.tax.trim() === ""
        ? "Invoice tax is missing; enter 0 when no tax applies."
        : "Invoice tax is not a valid decimal amount.",
      fieldName: "tax",
      expectedValue: "Numeric decimal value (0 when no tax applies)",
      actualValue: input.tax,
    });
  }

  if (!hasTotal) {
    issues.push({
      issueType: input.total == null || input.total.trim() === ""
        ? "missing_required_field"
        : "invalid_numeric_value",
      severity: "critical",
      description: "Invoice total amount is missing or non-numeric.",
      fieldName: "total",
      expectedValue: "Numeric decimal value",
      actualValue: input.total,
    });
  }

  const subtotalDec = new ExactDecimal(input.subtotal);
  const taxDec = new ExactDecimal(input.tax);
  const discountDec = new ExactDecimal(input.discount || "0.00").abs();
  const shippingDec = new ExactDecimal(input.shipping || "0.00");
  const totalDec = new ExactDecimal(input.total);

  // 6. Suspicious negative amounts
  if (hasTotal && totalDec.isNegative()) {
    issues.push({
      issueType: "suspicious_negative_amount",
      severity: "critical",
      description: `Invoice total amount (${totalDec.toFixed(2)}) is negative. Verify if document is a Credit Memo rather than a standard invoice.`,
      fieldName: "total",
      expectedValue: ">= 0.00",
      actualValue: totalDec.toFixed(2),
    });
  }
  if (hasSubtotal && subtotalDec.isNegative()) {
    issues.push({
      issueType: "suspicious_negative_amount",
      severity: "high",
      description: `Invoice subtotal (${subtotalDec.toFixed(2)}) is negative.`,
      fieldName: "subtotal",
      expectedValue: ">= 0.00",
      actualValue: subtotalDec.toFixed(2),
    });
  }

  // 7. Subtotal + Tax - Discount + Shipping == Total
  if (hasSubtotal && hasTax && hasTotal) {
    const expectedTotal = subtotalDec
      .add(taxDec)
      .sub(discountDec)
      .add(shippingDec);

    if (!expectedTotal.equalsWithinTolerance(totalDec, roundingTolerance)) {
      issues.push({
        issueType: "subtotal_tax_mismatch",
        severity: "critical",
        description: `Financial reconciliation failure: Subtotal (${subtotalDec.toFixed(2)}) + Tax (${taxDec.toFixed(2)}) - Discount (${discountDec.toFixed(2)}) + Shipping (${shippingDec.toFixed(2)}) = ${expectedTotal.toFixed(2)}, which does not match stated Total (${totalDec.toFixed(2)}) within ±${roundingTolerance} tolerance.`,
        fieldName: "total",
        expectedValue: expectedTotal.toFixed(2),
        actualValue: totalDec.toFixed(2),
      });
    }
  }

  // 8. Line items sum vs Subtotal & each line item quantity * unit_price == amount
  if (input.lineItems && input.lineItems.length > 0) {
    let lineSum = new ExactDecimal("0.00");
    let invalidLineItem = false;
    input.lineItems.forEach((item, idx) => {
      const fieldValues = [
        ["quantity", item.quantity],
        ["unit_price", item.unitPrice],
        ["amount", item.amount],
      ] as const;
      const invalidFields = fieldValues.filter(
        ([, value]) => !ExactDecimal.isValidNumberString(String(value))
      );
      if (!item.description.trim() || invalidFields.length > 0) {
        invalidLineItem = true;
        const fieldName = invalidFields.length > 0
          ? `line_items[${idx}].${invalidFields[0][0]}`
          : `line_items[${idx}].description`;
        issues.push({
          issueType: "invalid_line_item",
          severity: "high",
          description: `Line item #${idx + 1} has a missing description or invalid numeric value.`,
          fieldName,
          expectedValue: "Description and valid quantity, unit price, and amount",
          actualValue: invalidFields.length > 0
            ? String(invalidFields[0][1])
            : item.description,
        });
        return;
      }

      const qty = new ExactDecimal(item.quantity);
      const unit = new ExactDecimal(item.unitPrice);
      const amt = new ExactDecimal(item.amount);
      const expectedLineAmt = qty.mul(unit);

      if (qty.isNegative() || qty.isZero()) {
        invalidLineItem = true;
        issues.push({
          issueType: "invalid_line_item",
          severity: "high",
          description: `Line item #${idx + 1} quantity must be greater than zero.`,
          fieldName: `line_items[${idx}].quantity`,
          expectedValue: "> 0",
          actualValue: qty.toFixed(2),
        });
      }

      if (
        amt.isNegative() &&
        !item.description.toLowerCase().includes("discount") &&
        !item.description.toLowerCase().includes("credit")
      ) {
        issues.push({
          issueType: "suspicious_negative_amount",
          severity: "high",
          description: `Line item #${idx + 1} ('${item.description}') has a negative amount (${amt.toFixed(2)}) without an explicit discount/credit label.`,
          fieldName: `line_items[${idx}].amount`,
          expectedValue: ">= 0.00",
          actualValue: amt.toFixed(2),
        });
      }

      if (!expectedLineAmt.equalsWithinTolerance(amt, roundingTolerance)) {
        issues.push({
          issueType: "line_item_sum_mismatch",
          severity: "high",
          description: `Line item #${idx + 1} ('${item.description}') arithmetic mismatch: Quantity (${qty.toFixed(2)}) × Unit Price (${unit.toFixed(2)}) = ${expectedLineAmt.toFixed(2)}, but line amount states ${amt.toFixed(2)}.`,
          fieldName: `line_items[${idx}].amount`,
          expectedValue: expectedLineAmt.toFixed(2),
          actualValue: amt.toFixed(2),
        });
      }
      lineSum = lineSum.add(amt);
    });

    if (
      !invalidLineItem &&
      hasSubtotal &&
      !lineSum.equalsWithinTolerance(subtotalDec, roundingTolerance)
    ) {
      issues.push({
        issueType: "line_item_sum_mismatch",
        severity: "critical",
        description: `Sum of ${input.lineItems.length} line item amounts (${lineSum.toFixed(2)}) does not equal stated invoice Subtotal (${subtotalDec.toFixed(2)}). Variance: ${lineSum.sub(subtotalDec).toFixed(2)}.`,
        fieldName: "subtotal",
        expectedValue: lineSum.toFixed(2),
        actualValue: subtotalDec.toFixed(2),
      });
    }
  } else {
    issues.push({
      issueType: "missing_line_items",
      severity: "medium",
      description: "No invoice line items were extracted.",
      fieldName: "line_items",
      expectedValue: "At least one line item",
      actualValue: null,
    });
  }

  // 9. Low-confidence field detection
  if (input.confidenceData?.fields) {
    const threshold = input.confidenceData.low_confidence_threshold ?? 0.82;
    for (const [field, conf] of Object.entries(input.confidenceData.fields)) {
      if (typeof conf === "number" && conf < threshold) {
        issues.push({
          issueType: "low_confidence_field",
          severity: conf < 0.65 ? "high" : "medium",
          description: `AI / OCR confidence score for '${field}' is ${(conf * 100).toFixed(1)}%, below the enterprise governance threshold of ${(threshold * 100).toFixed(0)}%. Manual verification required.`,
          fieldName: field,
          expectedValue: `Confidence >= ${(threshold * 100).toFixed(0)}%`,
          actualValue: `${(conf * 100).toFixed(1)}%`,
        });
      }
    }
  }

  // 10. Duplicate invoice detection
  let isDuplicate = false;
  let duplicateOfInvoiceId: number | null = null;
  const normSupplier = normalizeSupplierName(input.supplierName);
  const cleanInvNum = (input.invoiceNumber || "").trim().toUpperCase();

  if (cleanInvNum && existingInvoices.length > 0) {
    for (const existing of existingInvoices) {
      if (currentDocumentId && existing.documentId === currentDocumentId) {
        continue;
      }
      const existingInvNum = (existing.invoiceNumber || "")
        .trim()
        .toUpperCase();
      const existingSupplier = existing.normalizedSupplier || "";
      const existingTotal = new ExactDecimal(existing.total);

      const sameInvNum = existingInvNum === cleanInvNum;
      const sameSupplier =
        normSupplier && existingSupplier && normSupplier === existingSupplier;
      const sameTotal =
        hasTotal &&
        existingTotal.equalsWithinTolerance(totalDec, roundingTolerance);

      if ((sameInvNum && sameSupplier) || (sameInvNum && sameTotal)) {
        isDuplicate = true;
        duplicateOfInvoiceId = existing.id;
        issues.push({
          issueType: "duplicate_invoice",
          severity: "critical",
          description: `Likely duplicate invoice detected: matches existing Invoice Record #${existing.id} (Invoice No: ${existing.invoiceNumber}, Supplier: ${input.supplierName}, Total: ${totalDec.toFixed(2)}). Per policy, record is flagged and preserved for auditor disposition.`,
          fieldName: "invoice_number",
          expectedValue: "Unique Invoice Record",
          actualValue: `${input.invoiceNumber} (Duplicate of Record #${existing.id})`,
        });
        break;
      }
    }
  }

  return {
    issues,
    isDuplicate,
    duplicateOfInvoiceId,
    reviewRequired: issues.length > 0,
  };
}
