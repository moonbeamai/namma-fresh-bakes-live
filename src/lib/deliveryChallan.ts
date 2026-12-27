import { isPlainExemptBreadOrRoti } from "@/lib/accountingExport";
import {
  buildUpiPaymentLink,
  DEFAULT_BAKERY_UPI_ID,
} from "@/lib/creditReminders";
import { getIstDateKey } from "@/lib/dailyPulse";
import { normalizeWhatsAppDigits } from "@/lib/whatsappNudge";
import type {
  BakedProductItem,
  BakeryDatabase,
  KhataEntry,
  OvernightOrder,
} from "@/types/bakery";

export interface DeliveryChallanLineInput {
  itemName: string;
  quantity: number;
  unit: string;
  unitRateInr: number;
}

export interface DeliveryChallanLineComputed {
  itemName: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  unitRateInr: number;
  gstRatePct: number;
  taxableAmountInr: number;
  cgstInr: number;
  sgstInr: number;
  lineTotalInr: number;
}

export interface BuildDeliveryChallanInput {
  partyName: string;
  phone?: string;
  items: DeliveryChallanLineInput[];
  dateIst?: string;
  challanNumber?: string;
  bakeryUpiId?: string;
  paymentStatus?: "15-Day Credit" | "Paid" | "Pending Collection";
  notes?: string;
}

export interface DeliveryChallanData {
  challanNumber: string;
  dateIst: string;
  partyName: string;
  phone: string;
  paymentStatus: "15-Day Credit" | "Paid" | "Pending Collection";
  bakeryUpiId: string;
  items: DeliveryChallanLineComputed[];
  taxableSubtotalInr: number;
  cgstTotalInr: number;
  sgstTotalInr: number;
  gstTotalInr: number;
  grandTotalInr: number;
  upiPaymentLink: string;
  whatsappMessage: string;
  whatsappUrl: string;
  notes: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function buildDefaultChallanNumber(dateIst: string, seq = 1): string {
  const compact = (dateIst || getIstDateKey(new Date())).replace(/-/g, "");
  const seqStr = String(Math.max(1, seq)).padStart(2, "0");
  return `NFB-DC-${compact}-${seqStr}`;
}

export function buildWhatsAppChallanMessage(input: {
  challanNumber: string;
  dateIst: string;
  partyName: string;
  paymentStatus: string;
  items: DeliveryChallanLineComputed[];
  taxableSubtotalInr: number;
  cgstTotalInr: number;
  sgstTotalInr: number;
  grandTotalInr: number;
  upiPaymentLink: string;
  bakeryUpiId: string;
}): string {
  const itemLines = input.items
    .map(
      (line, idx) =>
        `${idx + 1}. ${line.itemName} (HSN ${line.hsnCode}) — ${line.quantity} ${line.unit} x ₹${line.unitRateInr} = ₹${line.lineTotalInr.toLocaleString("en-IN")} (${line.gstRatePct}% GST incl.)`
    )
    .join("\n");

  const taxLine =
    input.cgstTotalInr + input.sgstTotalInr > 0
      ? `Taxable: ₹${input.taxableSubtotalInr.toLocaleString("en-IN")} | CGST 2.5%: ₹${input.cgstTotalInr.toFixed(2)} | SGST 2.5%: ₹${input.sgstTotalInr.toFixed(2)}`
      : `GST: 0% Nil-Rated (HSN 1905)`;

  const upiBlock = input.upiPaymentLink
    ? `\n\nPay via UPI (${input.bakeryUpiId}):\n${input.upiPaymentLink}`
    : "";

  return [
    `*NAMMA FRESH BAKES — Delivery Challan / Tax Invoice*`,
    `Bengaluru | Wholesale Bakery & Supply`,
    `Challan #: ${input.challanNumber}`,
    `Date (IST): ${input.dateIst}`,
    `Buyer: ${input.partyName} (${input.paymentStatus})`,
    ``,
    itemLines,
    ``,
    taxLine,
    `*Grand Total: ₹${input.grandTotalInr.toLocaleString("en-IN")}*`,
    upiBlock.trim(),
    ``,
    `Thank you for your business!`,
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export function buildDeliveryChallanData(
  input: BuildDeliveryChallanInput
): DeliveryChallanData {
  const partyName = input.partyName.trim() || "Valued Partner";
  const dateIst = input.dateIst?.trim() || getIstDateKey(new Date());
  const challanNumber =
    input.challanNumber?.trim() || buildDefaultChallanNumber(dateIst, 1);
  const paymentStatus = input.paymentStatus ?? "15-Day Credit";
  const effectiveUpiId =
    input.bakeryUpiId !== undefined && input.bakeryUpiId.trim() !== ""
      ? input.bakeryUpiId.trim()
      : DEFAULT_BAKERY_UPI_ID;

  const computedItems: DeliveryChallanLineComputed[] = (input.items ?? [])
    .filter((line) => line.itemName.trim() !== "" && line.quantity > 0)
    .map((line) => {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const rate = Math.max(0, Number(line.unitRateInr) || 0);
      const gross = round2(qty * rate);
      const exempt = isPlainExemptBreadOrRoti(line.itemName);

      if (exempt) {
        return {
          itemName: line.itemName.trim(),
          hsnCode: "1905",
          quantity: qty,
          unit: line.unit?.trim() || "pcs",
          unitRateInr: rate,
          gstRatePct: 0,
          taxableAmountInr: gross,
          cgstInr: 0,
          sgstInr: 0,
          lineTotalInr: gross,
        };
      }

      const taxable = round2(gross / 1.05);
      const gstTotal = round2(gross - taxable);
      const cgst = round2(gstTotal / 2);
      const sgst = round2(gstTotal - cgst);

      return {
        itemName: line.itemName.trim(),
        hsnCode: "1905",
        quantity: qty,
        unit: line.unit?.trim() || "pcs",
        unitRateInr: rate,
        gstRatePct: 5,
        taxableAmountInr: taxable,
        cgstInr: cgst,
        sgstInr: sgst,
        lineTotalInr: gross,
      };
    });

  const taxableSubtotalInr = round2(
    computedItems.reduce((sum, i) => sum + i.taxableAmountInr, 0)
  );
  const cgstTotalInr = round2(
    computedItems.reduce((sum, i) => sum + i.cgstInr, 0)
  );
  const sgstTotalInr = round2(
    computedItems.reduce((sum, i) => sum + i.sgstInr, 0)
  );
  const gstTotalInr = round2(cgstTotalInr + sgstTotalInr);
  const grandTotalInr = Math.round(
    computedItems.reduce((sum, i) => sum + i.lineTotalInr, 0)
  );

  const upiPaymentLink =
    grandTotalInr > 0
      ? buildUpiPaymentLink({
          bakeryUpiId: effectiveUpiId,
          retailerName: partyName,
          amountInr: grandTotalInr,
        })
      : "";

  const whatsappMessage = buildWhatsAppChallanMessage({
    challanNumber,
    dateIst,
    partyName,
    paymentStatus,
    items: computedItems,
    taxableSubtotalInr,
    cgstTotalInr,
    sgstTotalInr,
    grandTotalInr,
    upiPaymentLink,
    bakeryUpiId: effectiveUpiId,
  });

  const normalizedPhoneDigits = normalizeWhatsAppDigits(input.phone);
  const encodedText = encodeURIComponent(whatsappMessage);
  const whatsappUrl = normalizedPhoneDigits
    ? `https://wa.me/${normalizedPhoneDigits}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  return {
    challanNumber,
    dateIst,
    partyName,
    phone: input.phone?.trim() ?? "",
    paymentStatus,
    bakeryUpiId: effectiveUpiId,
    items: computedItems,
    taxableSubtotalInr,
    cgstTotalInr,
    sgstTotalInr,
    gstTotalInr,
    grandTotalInr,
    upiPaymentLink,
    whatsappMessage,
    whatsappUrl,
    notes: input.notes?.trim() ?? "",
  };
}

function parseItemToken(
  token: string,
  bakedProducts: BakedProductItem[],
  fallbackTotalInr?: number
): DeliveryChallanLineInput | null {
  const cleaned = token
    .replace(/Morning dispatch \(Overnight\):/i, "")
    .replace(/on \d+-day credit/i, "")
    .trim();
  // Matches: "280 pcs Buns", "40 Buns", "15 pcs Dilpasand"
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*(pcs|box|kg|unit|units|lot)?\s+(.+)$/i);
  if (!match) return null;
  const qty = Number(match[1]);
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const unitRaw = (match[2] ?? "pcs").toLowerCase();
  const itemText = match[3].trim();
  const matchedProduct = bakedProducts.find(
    (b) =>
      b.name.toLowerCase() === itemText.toLowerCase() ||
      itemText.toLowerCase().includes(b.name.toLowerCase())
  );
  const unitRateInr = matchedProduct
    ? matchedProduct.selling_price_inr
    : fallbackTotalInr && qty > 0
    ? Math.max(1, Math.round(fallbackTotalInr / qty))
    : 15;

  return {
    itemName: matchedProduct?.name ?? itemText,
    quantity: qty,
    unit: matchedProduct?.unit ?? unitRaw,
    unitRateInr,
  };
}

export function parseKhataEntryToChallanItems(
  entry: KhataEntry,
  bakedProducts: BakedProductItem[]
): DeliveryChallanLineInput[] {
  const body = entry.description.replace(
    /^Morning dispatch \(Overnight\):\s*/i,
    ""
  );
  const segments = body.split(",").map((s) => s.trim()).filter(Boolean);
  const parsed: DeliveryChallanLineInput[] = [];

  for (const seg of segments) {
    const item = parseItemToken(
      seg,
      bakedProducts,
      segments.length === 1 ? entry.amount_inr : undefined
    );
    if (item) parsed.push(item);
  }

  if (parsed.length > 0) {
    return parsed;
  }

  return [
    {
      itemName: entry.description || "Wholesale Bakery Supply",
      quantity: 1,
      unit: "lot",
      unitRateInr: Math.max(0, entry.amount_inr),
    },
  ];
}

export function parseOvernightOrderToChallanItems(
  order: OvernightOrder
): DeliveryChallanLineInput[] {
  return order.items.map((item) => ({
    itemName: item.itemName,
    quantity: item.quantity,
    unit: item.unit,
    unitRateInr: item.unitPrice,
  }));
}

export function extractChallanItemsForParty(
  state: BakeryDatabase,
  partyName: string
): {
  items: DeliveryChallanLineInput[];
  dateIst: string;
  paymentStatus: "15-Day Credit" | "Paid" | "Pending Collection";
  source: "committed_sale" | "overnight_order" | "balance_lot" | "default_quote";
} {
  const lower = partyName.trim().toLowerCase();
  const retailer = (state.retailers ?? []).find(
    (r) =>
      r.name.toLowerCase() === lower || r.name.toLowerCase().includes(lower)
  );
  const resolvedName = retailer?.name ?? partyName.trim();
  const resolvedLower = resolvedName.toLowerCase();

  // 1. Check latest committed credit sale for this party
  const latestSale = [...(state.khata_entries ?? [])]
    .filter(
      (e) =>
        e.status === "committed" &&
        e.category === "retailer_credit_sale" &&
        e.party_name.toLowerCase() === resolvedLower
    )
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )[0];

  if (latestSale) {
    return {
      items: parseKhataEntryToChallanItems(latestSale, state.baked_products ?? []),
      dateIst: getIstDateKey(latestSale.created_at),
      paymentStatus:
        retailer && retailer.current_balance_inr <= 0 ? "Paid" : "15-Day Credit",
      source: "committed_sale",
    };
  }

  // 2. Check recent overnight order (pending or dispatched)
  const latestOvernight = [...(state.overnight_orders ?? [])]
    .filter((o) => o.retailerName.toLowerCase() === resolvedLower)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0];

  if (latestOvernight) {
    return {
      items: parseOvernightOrderToChallanItems(latestOvernight),
      dateIst: getIstDateKey(latestOvernight.createdAt),
      paymentStatus:
        latestOvernight.status === "pending_morning"
          ? "Pending Collection"
          : retailer && retailer.current_balance_inr <= 0
          ? "Paid"
          : "15-Day Credit",
      source: latestOvernight.status === "pending_morning" ? "overnight_order" : "committed_sale",
    };
  }

  // 3. Fallback: outstanding balance lot or starter 20 Buns quote for ₹0 balance retailer
  if (retailer && retailer.current_balance_inr > 0) {
    return {
      items: [
        {
          itemName: "Wholesale Bakery Assorted Supply",
          quantity: 1,
          unit: "lot",
          unitRateInr: retailer.current_balance_inr,
        },
      ],
      dateIst: getIstDateKey(new Date()),
      paymentStatus: "15-Day Credit",
      source: "balance_lot",
    };
  }

  const defaultBun =
    (state.baked_products ?? []).find((b) =>
      b.name.toLowerCase().includes("bun")
    ) ?? state.baked_products?.[0];
  return {
    items: [
      {
        itemName: defaultBun?.name ?? "Buns",
        quantity: 20,
        unit: defaultBun?.unit ?? "pcs",
        unitRateInr: defaultBun?.selling_price_inr ?? 15,
      },
    ],
    dateIst: getIstDateKey(new Date()),
    paymentStatus: retailer && retailer.current_balance_inr <= 0 ? "Paid" : "15-Day Credit",
    source: "default_quote",
  };
}
