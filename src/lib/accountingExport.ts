import { getIstDateKey } from "@/lib/dailyPulse";
import type { BakeryDatabase, KhataEntry } from "@/lib/bakeryStore";

export interface GstAndAccountantSummary {
  asOfDateIst: string;
  totalKhataEntries: number;
  committedEntryCount: number;
  outwardGrossSalesInr: number;
  taxableOutwardSalesInr: number;
  exemptOutwardSalesInr: number;
  totalCgstInr: number;
  totalSgstInr: number;
  totalGstTaxInr: number;
  totalInwardSpendInr: number;
  retailerCount: number;
  supplierCount: number;
  retailersReceivableInr: number;
  suppliersPayableInr: number;
  rawMaterialCount: number;
  bakedProductCount: number;
  rawMaterialsStockValueInr: number;
  bakedProductsStockValueInr: number;
  closingInventoryValuationInr: number;
  utilityBillCount: number;
  totalUtilityBillsInr: number;
  pendingUtilityBillsInr: number;
}

export interface GeneratedCsvFile {
  id:
    | "gst_khata"
    | "party_ledger"
    | "inventory"
    | "utility_bills"
    | "stock_movements";
  title: string;
  subtitle: string;
  filename: string;
  rowCount: number;
  csvContent: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildRfc4180Csv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
}

function formatIstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const datePart = getIstDateKey(date);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart} ${timePart}`;
}

export function isPlainExemptBreadOrRoti(description: string): boolean {
  const text = description.toLowerCase();
  const hasExemptWord = /\b(plain\s*bread|white\s*bread|brown\s*bread|roti|chapati|phulka|khakhra|khakra)\b/i.test(
    text
  );
  const hasTaxableBakeryWord = /\b(bun|buns|puff|dilpasand|cake|rusk|biscuit|cookie|pastry)\b/i.test(
    text
  );
  return hasExemptWord && !hasTaxableBakeryWord;
}

interface KhataGstBreakdown {
  hsnCode: string;
  gstRatePct: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  paymentStatus: string;
}

export function classifyKhataEntryGst(entry: KhataEntry): KhataGstBreakdown {
  const isUndone = entry.status === "undone";
  const isOutwardSale =
    entry.category === "retailer_credit_sale" ||
    entry.category === "counter_collection";

  if (isOutwardSale) {
    const exempt = isPlainExemptBreadOrRoti(entry.description);
    if (exempt) {
      return {
        hsnCode: "1905",
        gstRatePct: 0,
        taxableValueInr: isUndone ? 0 : round2(entry.amount_inr),
        cgstInr: 0,
        sgstInr: 0,
        paymentStatus: isUndone
          ? "Undone / Reversed"
          : entry.category === "retailer_credit_sale"
          ? "Credit Sale (0% Nil-Rated)"
          : "Collected (0% Nil-Rated)",
      };
    }

    const gross = isUndone ? 0 : entry.amount_inr;
    const taxable = round2(gross / 1.05);
    const gstTotal = round2(gross - taxable);
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal - cgst);

    return {
      hsnCode: "1905",
      gstRatePct: 5,
      taxableValueInr: taxable,
      cgstInr: cgst,
      sgstInr: sgst,
      paymentStatus: isUndone
        ? "Undone / Reversed"
        : entry.category === "retailer_credit_sale"
        ? `Credit Sale (${entry.payment_mode})`
        : `Paid (${entry.payment_mode})`,
    };
  }

  if (entry.category === "retailer_payment") {
    return {
      hsnCode: "N/A",
      gstRatePct: 0,
      taxableValueInr: 0,
      cgstInr: 0,
      sgstInr: 0,
      paymentStatus: isUndone
        ? "Undone / Reversed"
        : `Receivable Receipt (${entry.payment_mode})`,
    };
  }

  if (entry.category === "supplier_payment") {
    return {
      hsnCode: "1101",
      gstRatePct: 0,
      taxableValueInr: isUndone ? 0 : round2(entry.amount_inr),
      cgstInr: 0,
      sgstInr: 0,
      paymentStatus: isUndone
        ? "Undone / Reversed"
        : `Inward Supply (${entry.payment_mode})`,
    };
  }

  // utility_payment or expense_slip
  return {
    hsnCode: entry.category === "utility_payment" ? "9969" : "9987",
    gstRatePct: 0,
    taxableValueInr: isUndone ? 0 : round2(entry.amount_inr),
    cgstInr: 0,
    sgstInr: 0,
    paymentStatus: isUndone
      ? "Undone / Reversed"
      : `Inward Expense (${entry.payment_mode})`,
  };
}

function inferRawMaterialHsn(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("maida") || lower.includes("flour") || lower.includes("atta")) {
    return "1101";
  }
  if (lower.includes("ghee") || lower.includes("butter") || lower.includes("milk")) {
    return "0405";
  }
  if (lower.includes("oil")) return "1512";
  if (lower.includes("sugar") || lower.includes("jaggery")) return "1701";
  if (lower.includes("yeast")) return "2102";
  return "2106";
}

function inferUtilityCategory(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("bescom") || lower.includes("electric") || lower.includes("power")) {
    return "Electricity";
  }
  if (lower.includes("bwssb") || lower.includes("water")) return "Water Supply";
  if (lower.includes("rent")) return "Premises Rent";
  if (lower.includes("fiber") || lower.includes("internet") || lower.includes("wifi")) {
    return "Telecom / Internet";
  }
  if (lower.includes("gas") || lower.includes("lpg")) return "Fuel / LPG";
  return "Operating Utility";
}

export function computeGstAndAccountantSummary(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GstAndAccountantSummary {
  const asOfDateIst = getIstDateKey(referenceDate);
  const khataEntries = state.khata_entries ?? [];
  const committed = khataEntries.filter((e) => e.status === "committed");

  let outwardGrossSalesInr = 0;
  let taxableOutwardSalesInr = 0;
  let exemptOutwardSalesInr = 0;
  let totalCgstInr = 0;
  let totalSgstInr = 0;
  let totalInwardSpendInr = 0;

  for (const entry of committed) {
    const gst = classifyKhataEntryGst(entry);
    if (
      entry.category === "retailer_credit_sale" ||
      entry.category === "counter_collection"
    ) {
      outwardGrossSalesInr += entry.amount_inr;
      if (gst.gstRatePct === 0) {
        exemptOutwardSalesInr += entry.amount_inr;
      } else {
        taxableOutwardSalesInr = round2(
          taxableOutwardSalesInr + gst.taxableValueInr
        );
        totalCgstInr = round2(totalCgstInr + gst.cgstInr);
        totalSgstInr = round2(totalSgstInr + gst.sgstInr);
      }
    } else if (
      entry.direction === "out" &&
      (entry.category === "supplier_payment" ||
        entry.category === "utility_payment" ||
        entry.category === "expense_slip")
    ) {
      totalInwardSpendInr += entry.amount_inr;
    }
  }

  const retailers = state.retailers ?? [];
  const suppliers = state.suppliers ?? [];
  const rawMaterials = state.raw_materials ?? [];
  const bakedProducts = state.baked_products ?? [];
  const utilityBills = state.utility_bills ?? [];

  const retailersReceivableInr = retailers.reduce(
    (sum, r) => sum + r.current_balance_inr,
    0
  );
  const suppliersPayableInr = suppliers.reduce(
    (sum, s) => sum + s.pending_payable_inr,
    0
  );
  const rawMaterialsStockValueInr = rawMaterials.reduce(
    (sum, r) => sum + Math.round(r.qty_in_stock * r.purchase_cost_inr),
    0
  );
  const bakedProductsStockValueInr = bakedProducts.reduce(
    (sum, b) => sum + Math.round(b.qty_in_stock * b.selling_price_inr),
    0
  );
  const totalUtilityBillsInr = utilityBills.reduce(
    (sum, b) => sum + b.amount_inr,
    0
  );
  const pendingUtilityBillsInr = utilityBills
    .filter((b) => b.status === "due")
    .reduce((sum, b) => sum + b.amount_inr, 0);

  return {
    asOfDateIst,
    totalKhataEntries: khataEntries.length,
    committedEntryCount: committed.length,
    outwardGrossSalesInr: round2(outwardGrossSalesInr),
    taxableOutwardSalesInr: round2(taxableOutwardSalesInr),
    exemptOutwardSalesInr: round2(exemptOutwardSalesInr),
    totalCgstInr: round2(totalCgstInr),
    totalSgstInr: round2(totalSgstInr),
    totalGstTaxInr: round2(totalCgstInr + totalSgstInr),
    totalInwardSpendInr: round2(totalInwardSpendInr),
    retailerCount: retailers.length,
    supplierCount: suppliers.length,
    retailersReceivableInr,
    suppliersPayableInr,
    rawMaterialCount: rawMaterials.length,
    bakedProductCount: bakedProducts.length,
    rawMaterialsStockValueInr,
    bakedProductsStockValueInr,
    closingInventoryValuationInr:
      rawMaterialsStockValueInr + bakedProductsStockValueInr,
    utilityBillCount: utilityBills.length,
    totalUtilityBillsInr,
    pendingUtilityBillsInr,
  };
}

export function generateGstKhataCsv(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile {
  const dateKey = getIstDateKey(referenceDate);
  const headers = [
    "Date (IST)",
    "Entry ID",
    "Direction (IN/OUT)",
    "Category",
    "Party Name",
    "Description",
    "HSN Code",
    "GST Rate %",
    "Taxable Value (INR)",
    "CGST 2.5% (INR)",
    "SGST 2.5% (INR)",
    "Gross Amount (INR)",
    "Payment Status",
  ];

  const khataRows = (state.khata_entries ?? []).map((entry) => {
    const gst = classifyKhataEntryGst(entry);
    return {
      sortMs: new Date(entry.created_at).getTime(),
      row: [
        formatIstDateTime(entry.created_at),
        entry.txn_id,
        entry.direction.toUpperCase(),
        entry.category,
        entry.party_name,
        entry.description,
        gst.hsnCode,
        gst.gstRatePct,
        gst.taxableValueInr,
        gst.cgstInr,
        gst.sgstInr,
        entry.status === "undone" ? 0 : entry.amount_inr,
        gst.paymentStatus,
      ],
    };
  });

  const wastageRows = (state.wastage_entries ?? [])
    .filter((w) => w.disposition === "wastage_spoiled")
    .map((w) => ({
      sortMs: new Date(w.timestamp).getTime(),
      row: [
        formatIstDateTime(w.timestamp),
        w.id,
        "OUT",
        "wastage_writeoff",
        "Spoilage / Wastage",
        `Day-end wastage: ${w.quantity} ${w.unit} ${w.itemName}${
          w.notes ? ` (${w.notes})` : ""
        }`,
        "1905",
        0,
        round2(w.estimatedCostLossInr),
        0,
        0,
        round2(w.estimatedCostLossInr),
        "Day-End Wastage / Spoilage",
      ],
    }));

  const rows = [...khataRows, ...wastageRows]
    .sort((a, b) => a.sortMs - b.sortMs)
    .map((item) => item.row);

  return {
    id: "gst_khata",
    title: "GST Sales & Khata Register",
    subtitle:
      "GSTR-1 / GSTR-3B ready register with HSN 1905 5% inclusive CGST/SGST & 0% nil-rated split",
    filename: `namma-fresh-bakes-gst-khata-${dateKey}.csv`,
    rowCount: rows.length,
    csvContent: buildRfc4180Csv(headers, rows),
  };
}

export function generatePartyLedgerCsv(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile {
  const dateKey = getIstDateKey(referenceDate);
  const headers = [
    "Party Type",
    "Party Name",
    "Phone",
    "Preferred Language",
    "Pending Balance (INR)",
    "Status",
  ];

  const nowMs = referenceDate.getTime();
  const retailerRows = (state.retailers ?? []).map((r) => {
    const overdueDays =
      r.current_balance_inr > 0 && r.oldest_unpaid_date
        ? Math.max(
            0,
            Math.floor((nowMs - new Date(r.oldest_unpaid_date).getTime()) / 86400000)
          )
        : 0;
    const status =
      r.current_balance_inr <= 0
        ? "Settled (₹0)"
        : overdueDays > r.credit_cycle_days
        ? `Overdue (${overdueDays}d > ${r.credit_cycle_days}d)`
        : `Receivable Due (${overdueDays}d)`;
    return [
      "Retailer (Receivable)",
      r.name,
      r.phone ?? "",
      r.preferredLanguage ?? "kn",
      r.current_balance_inr,
      status,
    ];
  });

  const supplierRows = (state.suppliers ?? []).map((s) => [
    "Supplier (Payable)",
    s.name,
    s.phone ?? "",
    "en",
    s.pending_payable_inr,
    s.pending_payable_inr > 0 ? "Payable Pending" : "Settled (₹0)",
  ]);

  const rows = [...retailerRows, ...supplierRows];
  return {
    id: "party_ledger",
    title: "Party Ledger Summary",
    subtitle: "Unified B2B Retailers (Receivables) & Suppliers (Payables) balances",
    filename: `namma-fresh-bakes-party-ledger-${dateKey}.csv`,
    rowCount: rows.length,
    csvContent: buildRfc4180Csv(headers, rows),
  };
}

export function generateInventoryValuationCsv(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile {
  const dateKey = getIstDateKey(referenceDate);
  const headers = [
    "Category (Raw Material / Baked Product)",
    "Item Name",
    "HSN Code",
    "Current Stock",
    "Unit",
    "Low Stock Threshold",
    "Unit Rate (INR)",
    "Total Stock Value (INR)",
  ];

  const rawRows = (state.raw_materials ?? []).map((item) => [
    "Raw Material",
    item.name,
    inferRawMaterialHsn(item.name),
    item.qty_in_stock,
    item.unit,
    item.low_stock_threshold,
    item.purchase_cost_inr,
    Math.round(item.qty_in_stock * item.purchase_cost_inr),
  ]);

  const bakedRows = (state.baked_products ?? []).map((item) => [
    "Baked Product",
    item.name,
    "1905",
    item.qty_in_stock,
    item.unit,
    item.batch_trigger_threshold,
    item.selling_price_inr,
    Math.round(item.qty_in_stock * item.selling_price_inr),
  ]);

  const rows = [...rawRows, ...bakedRows];
  return {
    id: "inventory",
    title: "Closing Inventory Valuation",
    subtitle: "Raw materials (at purchase cost) & baked products (at selling price)",
    filename: `namma-fresh-bakes-inventory-${dateKey}.csv`,
    rowCount: rows.length,
    csvContent: buildRfc4180Csv(headers, rows),
  };
}

export function generateUtilityBillsCsv(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile {
  const dateKey = getIstDateKey(referenceDate);
  const headers = [
    "Biller / Utility",
    "Category",
    "Due Date",
    "Amount (INR)",
    "Status (Paid / Pending)",
  ];

  const rows = (state.utility_bills ?? []).map((bill) => [
    bill.name,
    inferUtilityCategory(bill.name),
    bill.due_date,
    bill.amount_inr,
    bill.status === "paid" ? "Paid" : "Pending",
  ]);

  return {
    id: "utility_bills",
    title: "Utility Bills Register",
    subtitle: "BESCOM, BWSSB, rent, telecom, and scanned utility expenses",
    filename: `namma-fresh-bakes-utility-bills-${dateKey}.csv`,
    rowCount: rows.length,
    csvContent: buildRfc4180Csv(headers, rows),
  };
}

export function generateDailyStockMovementsCsv(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile {
  const dateKey = getIstDateKey(referenceDate);
  const headers = [
    "Date (IST)",
    "Timestamp",
    "Category (Raw Material / Baked Product)",
    "Movement (IN / OUT)",
    "Channel",
    "Party Name",
    "Item Name",
    "Quantity",
    "Unit",
    "Amount (INR)",
  ];

  const sortedMovements = [...(state.stock_movements ?? [])].sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const rows = sortedMovements.map((mov) => [
    mov.dateIst || getIstDateKey(mov.timestamp),
    formatIstDateTime(mov.timestamp),
    mov.category === "raw_material" ? "Raw Material" : "Baked Product",
    mov.direction,
    mov.channel,
    mov.partyName,
    mov.itemName,
    mov.quantity,
    mov.unit,
    round2(mov.amountInr),
  ]);

  return {
    id: "stock_movements",
    title: "Daily Stock Movement Register",
    subtitle:
      "Item IN & OUT log across counter sales, retailer dispatches, supplier restocks & scanned bills",
    filename: `namma-fresh-bakes-stock-movements-${dateKey}.csv`,
    rowCount: rows.length,
    csvContent: buildRfc4180Csv(headers, rows),
  };
}

export function generateAllAccountantCsvFiles(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile[] {
  return [
    generateGstKhataCsv(state, referenceDate),
    generatePartyLedgerCsv(state, referenceDate),
    generateInventoryValuationCsv(state, referenceDate),
    generateUtilityBillsCsv(state, referenceDate),
    generateDailyStockMovementsCsv(state, referenceDate),
  ];
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAllAccountantCsvs(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): GeneratedCsvFile[] {
  const files = generateAllAccountantCsvFiles(state, referenceDate);
  files.forEach((file, idx) => {
    setTimeout(() => {
      triggerCsvDownload(file.filename, file.csvContent);
    }, idx * 160);
  });
  return files;
}
