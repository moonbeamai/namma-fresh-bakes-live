import type { BakeryDatabase } from "@/lib/bakeryStore";

export interface DailyWorkingCapitalSnapshot {
  toReceiveInr: number;
  toPaySuppliersInr: number;
  pendingBillsInr: number;
  netWorkingPositionInr: number;
}

export interface DailyProfitAndCashflowPulse {
  asOfDateIst: string;
  todaysTxnCount: number;
  todaysGrossSalesInr: number;
  todaysCounterSalesInr: number;
  todaysCreditSalesInr: number;
  cashCollectedTodayInr: number;
  todaysRetailerCollectionsInr: number;
  todaysOutflowsInr: number;
  todaysRawSupplierSpendInr: number;
  todaysUtilityAndExpenseOutflowsInr: number;
  wastageLossTodayInr: number;
  clearanceRecoveredTodayInr: number;
  netDailyCashflowInr: number;
  estimatedGrossMarginInr: number;
  estimatedGrossMarginPct: number;
  marginEstimateLabel: string;
  workingCapital: DailyWorkingCapitalSnapshot;
  pulseStatus: "healthy" | "watch" | "negative";
  spokenSummaryEn: string;
}

export function getIstDateKey(input: string | Date = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatIstHeaderClock(input: string | Date = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
  const timePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace(/\b(am|pm)\b/gi, (match) => match.toUpperCase());
  return `IST · ${datePart}, ${timePart}`;
}

export function formatIstBusinessDate(input: string | Date = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const map = new Map(parts.map((p) => [p.type, p.value]));
  const weekday = map.get("weekday") ?? "";
  const day = map.get("day") ?? "";
  const month = map.get("month") ?? "";
  const year = map.get("year") ?? "";
  if (!day || !month || !year) {
    return getIstDateKey(date);
  }
  return weekday ? `${weekday}, ${day} ${month} ${year}` : `${day} ${month} ${year}`;
}

export function computeDailyProfitAndCashflowPulse(
  state: BakeryDatabase,
  referenceDate: Date = new Date()
): DailyProfitAndCashflowPulse {
  const todayKey = getIstDateKey(referenceDate);

  const todaysCommitted = (state.khata_entries ?? []).filter(
    (entry) =>
      entry.status === "committed" && getIstDateKey(entry.created_at) === todayKey
  );

  const todaysCounterSalesInr = todaysCommitted
    .filter(
      (e) => e.category === "counter_collection" && e.direction === "in"
    )
    .reduce((sum, e) => sum + e.amount_inr, 0);

  let todaysCreditSalesInr = todaysCommitted
    .filter((e) => e.category === "retailer_credit_sale")
    .reduce((sum, e) => sum + e.amount_inr, 0);

  // Also check any dispatched overnight orders from today that don't yet have a Khata dispatch row
  const dispatchedOvernightKhataKeys = new Set(
    todaysCommitted
      .filter(
        (e) =>
          e.category === "retailer_credit_sale" &&
          e.description.startsWith("Morning dispatch (Overnight):")
      )
      .map((e) => `${e.party_name.toLowerCase()}::${e.amount_inr}`)
  );

  let extraDispatchedOvernightCount = 0;
  for (const order of state.overnight_orders ?? []) {
    if (
      order.status === "dispatched" &&
      getIstDateKey(order.createdAt) === todayKey
    ) {
      const key = `${order.retailerName.toLowerCase()}::${order.totalAmount}`;
      if (!dispatchedOvernightKhataKeys.has(key)) {
        todaysCreditSalesInr += order.totalAmount;
        extraDispatchedOvernightCount += 1;
      }
    }
  }

  const todaysGrossSalesInr = todaysCounterSalesInr + todaysCreditSalesInr;

  const todaysRetailerCollectionsInr = todaysCommitted
    .filter((e) => e.category === "retailer_payment" && e.direction === "in")
    .reduce((sum, e) => sum + e.amount_inr, 0);

  const cashCollectedTodayInr =
    todaysCounterSalesInr + todaysRetailerCollectionsInr;

  const todaysRawSupplierSpendInr = todaysCommitted
    .filter((e) => e.category === "supplier_payment" && e.direction === "out")
    .reduce((sum, e) => sum + e.amount_inr, 0);

  const todaysUtilityAndExpenseOutflowsInr = todaysCommitted
    .filter(
      (e) =>
        (e.category === "utility_payment" || e.category === "expense_slip") &&
        e.direction === "out"
    )
    .reduce((sum, e) => sum + e.amount_inr, 0);

  const todaysOutflowsInr =
    todaysRawSupplierSpendInr + todaysUtilityAndExpenseOutflowsInr;

  const todaysWastageEntries = (state.wastage_entries ?? []).filter(
    (w) => (w.dateIst || getIstDateKey(w.timestamp)) === todayKey
  );
  const wastageLossTodayInr = todaysWastageEntries.reduce(
    (sum, w) => sum + w.estimatedCostLossInr,
    0
  );
  const clearanceRecoveredTodayInr = todaysWastageEntries.reduce(
    (sum, w) => sum + w.recoveredAmountInr,
    0
  );

  const netDailyCashflowInr = cashCollectedTodayInr - todaysOutflowsInr;

  const estimatedGrossMarginInr =
    todaysGrossSalesInr - todaysRawSupplierSpendInr - wastageLossTodayInr;
  const estimatedGrossMarginPct =
    todaysGrossSalesInr > 0
      ? Math.round((estimatedGrossMarginInr / todaysGrossSalesInr) * 1000) / 10
      : 0;

  const toReceiveInr = (state.retailers ?? []).reduce(
    (sum, r) => sum + r.current_balance_inr,
    0
  );
  const toPaySuppliersInr = (state.suppliers ?? []).reduce(
    (sum, s) => sum + s.pending_payable_inr,
    0
  );
  const pendingBillsInr = (state.utility_bills ?? [])
    .filter((b) => b.status === "due")
    .reduce((sum, b) => sum + b.amount_inr, 0);
  const netWorkingPositionInr =
    toReceiveInr - toPaySuppliersInr - pendingBillsInr;

  const todaysTxnCount = todaysCommitted.length + extraDispatchedOvernightCount;

  const pulseStatus: "healthy" | "watch" | "negative" =
    netDailyCashflowInr < 0 || estimatedGrossMarginInr < 0
      ? "negative"
      : todaysTxnCount === 0 ||
        netWorkingPositionInr < 0 ||
        (todaysGrossSalesInr > 0 && estimatedGrossMarginPct < 20)
      ? "watch"
      : "healthy";

  const formatInr = (n: number) => `₹${Math.abs(n).toLocaleString("en-IN")}`;
  const netFlowSign = netDailyCashflowInr >= 0 ? "+" : "-";
  const workingPosSign = netWorkingPositionInr >= 0 ? "+" : "-";

  const spokenSummaryEn =
    `Daily Profit & Cashflow Pulse for ${todayKey}. ` +
    `Today's gross sales are ${formatInr(todaysGrossSalesInr)}, with ${formatInr(
      cashCollectedTodayInr
    )} cash collected and ${formatInr(todaysOutflowsInr)} in outflows, giving a net daily cashflow of ${netFlowSign}${formatInr(
      netDailyCashflowInr
    )}. ` +
    `Estimated gross margin is ${
      estimatedGrossMarginInr >= 0 ? "" : "-"
    }${formatInr(estimatedGrossMarginInr)} (${estimatedGrossMarginPct}%)${
      wastageLossTodayInr > 0
        ? `, after accounting for ${formatInr(wastageLossTodayInr)} in today's wastage/spoilage`
        : ""
    }. ` +
    `Working capital stands at ${formatInr(toReceiveInr)} to receive, ${formatInr(
      toPaySuppliersInr
    )} to pay suppliers, and ${formatInr(
      pendingBillsInr
    )} in unpaid bills, for a net working position of ${workingPosSign}${formatInr(
      netWorkingPositionInr
    )}.`;

  return {
    asOfDateIst: todayKey,
    todaysTxnCount,
    todaysGrossSalesInr,
    todaysCounterSalesInr,
    todaysCreditSalesInr,
    cashCollectedTodayInr,
    todaysRetailerCollectionsInr,
    todaysOutflowsInr,
    todaysRawSupplierSpendInr,
    todaysUtilityAndExpenseOutflowsInr,
    wastageLossTodayInr,
    clearanceRecoveredTodayInr,
    netDailyCashflowInr,
    estimatedGrossMarginInr,
    estimatedGrossMarginPct,
    marginEstimateLabel:
      "Operational estimate: Today's Gross Sales minus Direct Raw Supplier Spend & Today's Wastage/Spoilage",
    workingCapital: {
      toReceiveInr,
      toPaySuppliersInr,
      pendingBillsInr,
      netWorkingPositionInr,
    },
    pulseStatus,
    spokenSummaryEn,
  };
}
