"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  TrendingUp,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { computeDailyProfitAndCashflowPulse } from "@/lib/dailyPulse";
import type { BakeryDatabase } from "@/types/bakery";

interface DailyPulseModalProps {
  db: BakeryDatabase | null;
  liveConnected: boolean;
  onClose: () => void;
  onSpeakWithGeminiLive: (spokenSummaryEn: string) => boolean;
}

export function DailyPulseModal({
  db,
  liveConnected,
  onClose,
  onSpeakWithGeminiLive,
}: DailyPulseModalProps) {
  const [isSpeakingLocal, setIsSpeakingLocal] = useState(false);

  const pulse = useMemo(
    () =>
      db
        ? computeDailyProfitAndCashflowPulse(db)
        : computeDailyProfitAndCashflowPulse({
            raw_materials: [],
            baked_products: [],
            suppliers: [],
            retailers: [],
            khata_entries: [],
            approval_queue: [],
            utility_bills: [],
            overnight_orders: [],
            stock_movements: [],
            wastage_entries: [],
          }),
    [db]
  );

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleReadAloud = () => {
    if (isSpeakingLocal) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeakingLocal(false);
      return;
    }

    if (liveConnected) {
      const sent = onSpeakWithGeminiLive(pulse.spokenSummaryEn);
      if (sent) return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(pulse.spokenSummaryEn);
      utterance.lang = "en-IN";
      utterance.rate = 1.0;
      utterance.onend = () => setIsSpeakingLocal(false);
      utterance.onerror = () => setIsSpeakingLocal(false);
      setIsSpeakingLocal(true);
      window.speechSynthesis.speak(utterance);
    }
  };

  const netCashflowPositive = pulse.netDailyCashflowInr > 0;
  const netCashflowNegative = pulse.netDailyCashflowInr < 0;
  const netWorkingPositive = pulse.workingCapital.netWorkingPositionInr >= 0;

  const statusBadge =
    pulse.pulseStatus === "negative"
      ? {
          label: "Negative Cashflow / Watch Margin",
          className: "border-[#FAD2CF] bg-[#FCE8E6] text-[#D93025]",
          dot: "bg-[#D93025]",
        }
      : pulse.pulseStatus === "watch"
      ? {
          label:
            pulse.todaysTxnCount === 0
              ? "Awaiting Today's Entries"
              : "Watch Payables / Margin",
          className: "border-[#FAD29C] bg-[#FEF7E0] text-[#B06000]",
          dot: "bg-[#F9AB00]",
        }
      : {
          label: "Pulse Healthy",
          className: "border-[#CEEAD6] bg-[#E6F4EA] text-[#1E8E3E]",
          dot: "bg-[#1E8E3E]",
        };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Owner Daily Profit and Cashflow Pulse"
    >
      <div className="my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] border border-[#D2E3FC]">
              <Activity className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#202124]">
                  Owner Daily Profit &amp; Cashflow Pulse
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-semibold ${statusBadge.className}`}
                >
                  <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-sm text-[#5F6368]">
                IST Date: {pulse.asOfDateIst} · {pulse.todaysTxnCount}{" "}
                {pulse.todaysTxnCount === 1 ? "transaction" : "transactions"} logged today
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Pulse"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* 4 Metric Tiles */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Tile 1: Today's Sales */}
            <div className="rounded-2xl border border-[#D2E3FC] bg-[#E8F0FE]/45 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#1A73E8]">
                  Today&apos;s Sales (Gross)
                </span>
                <TrendingUp className="h-4 w-4 text-[#1A73E8] shrink-0" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#202124]">
                ₹{pulse.todaysGrossSalesInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-sm text-[#5F6368]">
                Counter: ₹{pulse.todaysCounterSalesInr.toLocaleString("en-IN")} · Credit: ₹
                {pulse.todaysCreditSalesInr.toLocaleString("en-IN")}
              </div>
            </div>

            {/* Tile 2: Cash Collected */}
            <div className="rounded-2xl border border-[#CEEAD6] bg-[#E6F4EA]/55 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#1E8E3E]">
                  Cash Collected Today
                </span>
                <ArrowDownLeft className="h-4 w-4 text-[#1E8E3E] shrink-0" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#1E8E3E]">
                +₹{pulse.cashCollectedTodayInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-sm text-[#5F6368]">
                Counter: ₹{pulse.todaysCounterSalesInr.toLocaleString("en-IN")} · Retailers: ₹
                {pulse.todaysRetailerCollectionsInr.toLocaleString("en-IN")}
              </div>
            </div>

            {/* Tile 3: Outflows */}
            <div className="rounded-2xl border border-[#FAD2CF] bg-[#FCE8E6]/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#D93025]">
                  Today&apos;s Outflows / Spend
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#D93025] shrink-0" />
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#D93025]">
                -₹{pulse.todaysOutflowsInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-sm text-[#5F6368]">
                Suppliers/Raw: ₹{pulse.todaysRawSupplierSpendInr.toLocaleString("en-IN")} · Bills/Misc: ₹
                {pulse.todaysUtilityAndExpenseOutflowsInr.toLocaleString("en-IN")}
              </div>
            </div>

            {/* Tile 4: Net Cashflow */}
            <div
              className={`rounded-2xl border p-3.5 ${
                netCashflowNegative
                  ? "border-[#FAD2CF] bg-[#FCE8E6]/70"
                  : netCashflowPositive
                  ? "border-[#CEEAD6] bg-[#E6F4EA]/70"
                  : "border-[#FAD29C] bg-[#FEF7E0]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-sm font-semibold ${
                    netCashflowNegative
                      ? "text-[#D93025]"
                      : netCashflowPositive
                      ? "text-[#1E8E3E]"
                      : "text-[#B06000]"
                  }`}
                >
                  Net Daily Cashflow
                </span>
                <IndianRupee
                  className={`h-4 w-4 shrink-0 ${
                    netCashflowNegative
                      ? "text-[#D93025]"
                      : netCashflowPositive
                      ? "text-[#1E8E3E]"
                      : "text-[#B06000]"
                  }`}
                />
              </div>
              <div
                className={`mt-1 font-mono text-xl font-bold ${
                  netCashflowNegative
                    ? "text-[#D93025]"
                    : netCashflowPositive
                    ? "text-[#1E8E3E]"
                    : "text-[#202124]"
                }`}
              >
                {pulse.netDailyCashflowInr > 0
                  ? "+"
                  : pulse.netDailyCashflowInr < 0
                  ? "-"
                  : ""}
                ₹{Math.abs(pulse.netDailyCashflowInr).toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-sm text-[#5F6368]">
                Cash Collected − Outflows
              </div>
            </div>
          </div>

          {/* Estimated Gross Margin Strip */}
          <div className="rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#202124]">
                    Estimated Gross Margin
                  </span>
                  <span className="rounded-full bg-[#FFFFFF] px-2.5 py-0.5 text-sm font-medium text-[#5F6368] ring-1 ring-[#E8EAED]">
                    Operational Estimate
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-[#5F6368]">
                  {pulse.marginEstimateLabel}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div
                  className={`font-mono text-base font-bold ${
                    pulse.estimatedGrossMarginInr < 0
                      ? "text-[#D93025]"
                      : "text-[#1E8E3E]"
                  }`}
                >
                  {pulse.estimatedGrossMarginInr < 0 ? "-" : ""}₹
                  {Math.abs(pulse.estimatedGrossMarginInr).toLocaleString("en-IN")}{" "}
                  <span className="text-sm font-semibold">
                    ({pulse.estimatedGrossMarginPct}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] pt-2 text-sm">
              <span className="font-medium text-[#5F6368]">
                Today&apos;s Wastage / Spoilage
              </span>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                {pulse.clearanceRecoveredTodayInr > 0 && (
                  <span className="rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-semibold text-[#1E8E3E]">
                    Clearance +₹
                    {pulse.clearanceRecoveredTodayInr.toLocaleString("en-IN")}
                  </span>
                )}
                <span
                  className={`font-semibold ${
                    pulse.wastageLossTodayInr > 0
                      ? "text-[#D93025]"
                      : "text-[#5F6368]"
                  }`}
                >
                  -₹{pulse.wastageLossTodayInr.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Working Capital Snapshot */}
          <div className="rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wallet className="h-4 w-4 text-[#1A73E8] shrink-0" />
                <h4 className="text-sm font-semibold text-[#202124]">
                  Working Capital Snapshot (Live Cloud Firestore)
                </h4>
              </div>
              <span
                className={`rounded-full px-3 py-0.5 font-mono text-sm font-bold ${
                  netWorkingPositive
                    ? "bg-[#E6F4EA] text-[#1E8E3E]"
                    : "bg-[#FCE8E6] text-[#D93025]"
                }`}
              >
                Net Position: {netWorkingPositive ? "+" : "-"}₹
                {Math.abs(
                  pulse.workingCapital.netWorkingPositionInr
                ).toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/45 p-3">
                <div className="text-sm font-medium text-[#1E8E3E]">
                  To Receive
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#202124]">
                  ₹{pulse.workingCapital.toReceiveInr.toLocaleString("en-IN")}
                </div>
              </div>

              <div className="rounded-xl border border-[#FAD2CF] bg-[#FCE8E6]/45 p-3">
                <div className="text-sm font-medium text-[#D93025]">
                  To Pay Suppliers
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#202124]">
                  ₹
                  {pulse.workingCapital.toPaySuppliersInr.toLocaleString(
                    "en-IN"
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#FAD29C] bg-[#FEF7E0]/55 p-3">
                <div className="text-sm font-medium text-[#B06000]">
                  Unpaid Bills
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#202124]">
                  ₹{pulse.workingCapital.pendingBillsInr.toLocaleString("en-IN")}
                </div>
              </div>

              <div className="rounded-xl border border-[#D2E3FC] bg-[#E8F0FE]/55 p-3">
                <div className="text-sm font-medium text-[#1A73E8]">
                  Net Position
                </div>
                <div
                  className={`mt-0.5 font-mono text-base font-bold ${
                    netWorkingPositive ? "text-[#1E8E3E]" : "text-[#D93025]"
                  }`}
                >
                  {netWorkingPositive ? "+" : "-"}₹
                  {Math.abs(
                    pulse.workingCapital.netWorkingPositionInr
                  ).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <button
            type="button"
            onClick={handleReadAloud}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              isSpeakingLocal
                ? "bg-[#D93025] text-white hover:bg-[#B3261E]"
                : "bg-[#1A73E8] text-white shadow-2xs hover:bg-[#1765CC]"
            }`}
          >
            {isSpeakingLocal ? (
              <>
                <VolumeX className="h-4 w-4" />
                Stop Reading
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                {liveConnected
                  ? "Read Pulse Aloud (Gemini Voice)"
                  : "Read Pulse Aloud"}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
