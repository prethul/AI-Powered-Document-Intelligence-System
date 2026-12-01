# Application Walkthrough & Deliverables Verification Checklist

## 1. Five-Minute Technical Demonstration Walkthrough
1. **Dashboard Overview**: Open `/` to inspect real PostgreSQL metrics (7 ingested documents, 4 open validation issues, 1 duplicate invoice, format distribution chart, and exception breakdown). Click **"Test Empty Database State"** and **"Load Enterprise Sample Dataset"** to verify both empty-state handling and live database seeding.
2. **Upload Documents**: Navigate to **Upload Documents** in the sidebar. Drag-and-drop any `.pdf`, `.xlsx`, `.csv`, `.jpg`, `.png`, or `.tiff` file, or click one of the **Instant Sample Invoice Generators** (e.g., *Math Mismatch Invoice PDF*) to run the live upload, OCR, AI extraction, and Decimal validation pipeline.
3. **Document Library & Two-Column Inspector**: Open **Documents**, filter by format or validation status, and click **Inspect** on `INV-2026-0089_Meridian_Logistics_Scanned.pdf`.
   - **Left Column**: Navigate pages (`Page 1 of 3`), adjust zoom (`75%`–`150%`), switch between **Document View** and **Raw OCR Text**, or click **Download Document**.
   - **Right Column**: Inspect the `subtotal_tax_mismatch` and `line_item_sum_mismatch` alerts, edit `Subtotal` to `8250.00` and `Total` to `8930.00`, and click **Save Corrections** to watch `ExactDecimal` re-validate the record and log the change in **Manual Review & Correction History**.
4. **Validation Center**: Open **Validation Center** to filter exceptions by severity (`critical`, `high`, `medium`), or click **Apply Expected Value & Resolve** on any arithmetic discrepancy.
5. **Cross Verification**: Open **Cross Verification**, select `INV-2026-0041_Apex_Cloud_Services.pdf` (Source PDF) and `INV-2026-0041_Q1_Financial_Ledger.xlsx` (Target Excel Report), and click **Run Cross-Verification** to inspect the `$500.00` discrepancy highlighted in the reconciliation matrix.
6. **Document Search**: Open **Document Search** and toggle between **Keyword (PostgreSQL FTS)**, **Semantic (Vector Embeddings)**, and **Hybrid Search** with structured amount and currency filters.
7. **Analytics & CSV Export**: Open **Analytics & Reports** to review field-level accuracy (`100%`), validation detection rate (`100%`), and click **Export Analytics CSV Report**.
