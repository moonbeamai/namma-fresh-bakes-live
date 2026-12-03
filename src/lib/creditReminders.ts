import { getIstDateKey } from "@/lib/dailyPulse";
import type { BakeryDatabase } from "@/lib/bakeryStore";

export const DEFAULT_CREDIT_PERIOD_DAYS = 15;
export const DEFAULT_BAKERY_UPI_ID = "nammafreshbakes@okicici";

export type CreditCountdownStatus =
  | "settled"
  | "overdue"
  | "due_today"
  | "friendly_nudge_due"
  | "due_soon_3d"
  | "due_soon_5d"
  | "within_cycle";

export type CreditBadgeTone = "green" | "amber" | "red" | "neutral";

export interface CreditCountdownMetrics {
  balanceInr: number;
  creditPeriodDays: number;
  creditStartDate: string;
  daysElapsed: number;
  daysRemaining: number;
  status: CreditCountdownStatus;
  badgeLabel: string;
  shortLabel: string;
  tone: CreditBadgeTone;
  needsAttention: boolean;
}

export interface RetailerCreditReminderItem extends CreditCountdownMetrics {
  buyer_id: string;
  name: string;
  phone: string;
  preferredLanguage: "kn" | "hi" | "en";
}

export interface SupplierCreditReminderItem extends CreditCountdownMetrics {
  supplier_id: string;
  name: string;
  phone: string;
  items_supplied: string;
  tier: "overdue" | "due_today" | "due_3d" | "due_5d" | "within_cycle" | "settled";
}

export interface AllCreditRemindersSummary {
  asOfDateIst: string;
  bakeryUpiId: string;
  retailersDueForNudge: RetailerCreditReminderItem[];
  allRetailers: RetailerCreditReminderItem[];
  supplierPaymentReminders: SupplierCreditReminderItem[];
  allSuppliers: SupplierCreditReminderItem[];
  totalRetailerNudgeCount: number;
  totalSupplierAlertCount: number;
  totalReminderCount: number;
}

function parseIstDateParts(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map((v) => Number(v));
  if (!y || !m || !d) return NaN;
  return Date.UTC(y, m - 1, d);
}

export function computeIstDaysElapsed(
  startDateIso?: string,
  referenceDate: Date = new Date()
): number {
  if (!startDateIso) return 0;
  const startKey = getIstDateKey(startDateIso);
  const todayKey = getIstDateKey(referenceDate);
  if (!startKey || !todayKey) return 0;
  const startUtc = parseIstDateParts(startKey);
  const todayUtc = parseIstDateParts(todayKey);
  if (Number.isNaN(startUtc) || Number.isNaN(todayUtc)) return 0;
  return Math.max(0, Math.round((todayUtc - startUtc) / 86400000));
}

export function computeCreditCountdown(input: {
  balanceInr: number;
  creditPeriodDays?: number;
  creditStartDate?: string;
  fallbackStartDate?: string;
  partyType: "retailer" | "supplier";
  referenceDate?: Date;
}): CreditCountdownMetrics {
  const periodDays =
    input.creditPeriodDays && input.creditPeriodDays > 0
      ? Math.round(input.creditPeriodDays)
      : DEFAULT_CREDIT_PERIOD_DAYS;
  const effectiveStart =
    input.creditStartDate?.trim() || input.fallbackStartDate?.trim() || "";

  if (input.balanceInr <= 0 || !effectiveStart) {
    return {
      balanceInr: Math.max(0, input.balanceInr),
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed: 0,
      daysRemaining: periodDays,
      status: "settled",
      badgeLabel: "Settled (₹0)",
      shortLabel: "Settled",
      tone: "neutral",
      needsAttention: false,
    };
  }

  const daysElapsed = computeIstDaysElapsed(
    effectiveStart,
    input.referenceDate ?? new Date()
  );
  const daysRemaining = periodDays - daysElapsed;

  if (daysRemaining < 0) {
    const overdueBy = Math.abs(daysRemaining);
    return {
      balanceInr: input.balanceInr,
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed,
      daysRemaining,
      status: "overdue",
      badgeLabel: `Day ${daysElapsed}/${periodDays} · Overdue ${overdueBy}d`,
      shortLabel: `Overdue ${overdueBy}d`,
      tone: "red",
      needsAttention: true,
    };
  }

  if (daysRemaining === 0) {
    return {
      balanceInr: input.balanceInr,
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed,
      daysRemaining: 0,
      status: "due_today",
      badgeLabel: `Day ${periodDays}/${periodDays} · Due Today`,
      shortLabel: "Due Today",
      tone: "red",
      needsAttention: true,
    };
  }

  if (input.partyType === "retailer") {
    if (daysElapsed >= 10 || daysRemaining <= 5) {
      return {
        balanceInr: input.balanceInr,
        creditPeriodDays: periodDays,
        creditStartDate: effectiveStart,
        daysElapsed,
        daysRemaining,
        status: "friendly_nudge_due",
        badgeLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left · Nudge Due`,
        shortLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left`,
        tone: "amber",
        needsAttention: true,
      };
    }

    return {
      balanceInr: input.balanceInr,
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed,
      daysRemaining,
      status: "within_cycle",
      badgeLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left`,
      shortLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left`,
      tone: "green",
      needsAttention: false,
    };
  }

  // Supplier owner alerts: 3-day tier and 5-day tier before due
  if (daysRemaining <= 3) {
    return {
      balanceInr: input.balanceInr,
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed,
      daysRemaining,
      status: "due_soon_3d",
      badgeLabel: `3d Alert · Due in ${daysRemaining}d (Day ${daysElapsed}/${periodDays})`,
      shortLabel: `Due in ${daysRemaining}d (Day ${daysElapsed}/${periodDays})`,
      tone: "red",
      needsAttention: true,
    };
  }

  if (daysRemaining <= 5) {
    return {
      balanceInr: input.balanceInr,
      creditPeriodDays: periodDays,
      creditStartDate: effectiveStart,
      daysElapsed,
      daysRemaining,
      status: "due_soon_5d",
      badgeLabel: `5d Alert · Due in ${daysRemaining}d (Day ${daysElapsed}/${periodDays})`,
      shortLabel: `Due in ${daysRemaining}d (Day ${daysElapsed}/${periodDays})`,
      tone: "amber",
      needsAttention: true,
    };
  }

  return {
    balanceInr: input.balanceInr,
    creditPeriodDays: periodDays,
    creditStartDate: effectiveStart,
    daysElapsed,
    daysRemaining,
    status: "within_cycle",
    badgeLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left`,
    shortLabel: `Day ${daysElapsed}/${periodDays} • ${daysRemaining}d left`,
    tone: "green",
    needsAttention: false,
  };
}

export function buildUpiPaymentLink(input: {
  bakeryUpiId?: string;
  retailerName: string;
  amountInr: number;
}): string {
  const pa = (input.bakeryUpiId ?? "").trim();
  const amount = Math.max(0, input.amountInr || 0);
  if (!pa || amount <= 0) return "";
  return (
    `upi://pay?pa=${encodeURIComponent(pa)}` +
    `&pn=${encodeURIComponent("Namma Fresh Bakes")}` +
    `&am=${amount.toFixed(2)}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent(`Bakery Khata - ${input.retailerName.trim()}`)}`
  );
}

export function computeAllCreditReminders(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): AllCreditRemindersSummary {
  const asOfDateIst = getIstDateKey(referenceDate);
  const bakeryUpiId = state.bakeryUpiId?.trim() || DEFAULT_BAKERY_UPI_ID;

  const allRetailers: RetailerCreditReminderItem[] = (state.retailers ?? []).map(
    (r) => {
      const countdown = computeCreditCountdown({
        balanceInr: r.current_balance_inr,
        creditPeriodDays: r.creditPeriodDays ?? r.credit_cycle_days,
        creditStartDate: r.creditStartDate,
        fallbackStartDate: r.oldest_unpaid_date,
        partyType: "retailer",
        referenceDate,
      });
      return {
        ...countdown,
        buyer_id: r.buyer_id,
        name: r.name,
        phone: r.phone ?? "",
        preferredLanguage: r.preferredLanguage ?? "kn",
      };
    }
  );

  const allSuppliers: SupplierCreditReminderItem[] = (state.suppliers ?? []).map(
    (s) => {
      const countdown = computeCreditCountdown({
        balanceInr: s.pending_payable_inr,
        creditPeriodDays: s.creditPeriodDays,
        creditStartDate: s.creditStartDate,
        partyType: "supplier",
        referenceDate,
      });
      const tier: SupplierCreditReminderItem["tier"] =
        countdown.status === "overdue"
          ? "overdue"
          : countdown.status === "due_today"
          ? "due_today"
          : countdown.status === "due_soon_3d"
          ? "due_3d"
          : countdown.status === "due_soon_5d"
          ? "due_5d"
          : countdown.status === "within_cycle"
          ? "within_cycle"
          : "settled";
      return {
        ...countdown,
        supplier_id: s.supplier_id,
        name: s.name,
        phone: s.phone,
        items_supplied: s.items_supplied,
        tier,
      };
    }
  );

  const retailersDueForNudge = allRetailers
    .filter((r) => r.needsAttention)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const supplierPaymentReminders = allSuppliers
    .filter((s) => s.needsAttention)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    asOfDateIst,
    bakeryUpiId,
    retailersDueForNudge,
    allRetailers,
    supplierPaymentReminders,
    allSuppliers,
    totalRetailerNudgeCount: retailersDueForNudge.length,
    totalSupplierAlertCount: supplierPaymentReminders.length,
    totalReminderCount:
      retailersDueForNudge.length + supplierPaymentReminders.length,
  };
}
