"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FunctionCall } from "@google/genai";
import { TopHeader } from "@/components/TopHeader";
import {
  VoiceConsoleCard,
  type DemoCommand,
} from "@/components/VoiceConsoleCard";
import { ActionFeedColumn } from "@/components/ActionFeedColumn";
import { RegistersColumn } from "@/components/RegistersColumn";
import { OvernightOrdersBar } from "@/components/OvernightOrdersBar";
import {
  BillScannerModal,
  type BillCommitPayload,
} from "@/components/BillScannerModal";
import {
  WhatsAppNudgeModal,
  type WhatsAppNudgeModalTarget,
} from "@/components/WhatsAppNudgeModal";
import { DailyPulseModal } from "@/components/DailyPulseModal";
import { ExportAccountantModal } from "@/components/ExportAccountantModal";
import { LogBatchModal } from "@/components/LogBatchModal";
import { DayEndCloseoutModal } from "@/components/DayEndCloseoutModal";
import {
  DeliveryChallanModal,
  type DeliveryChallanModalTarget,
} from "@/components/DeliveryChallanModal";
import { GuidedDemoOverlay } from "@/components/GuidedDemoOverlay";
import { BottomTelemetryBar } from "@/components/BottomTelemetryBar";
import {
  extractChallanItemsForParty,
  parseKhataEntryToChallanItems,
  parseOvernightOrderToChallanItems,
} from "@/lib/deliveryChallan";
import { validateDeliveryChallanItems } from "@/lib/bakeryRecipes";
import { getIstDateKey } from "@/lib/dailyPulse";
import {
  GUIDED_DEMO_STEPS,
  type DemoSamplePrompt,
  type GuidedDemoStep,
} from "@/lib/guidedDemoSteps";
import {
  computeCreditCountdown,
  DEFAULT_BAKERY_UPI_ID,
} from "@/lib/creditReminders";
import {
  LiveVoiceClient,
  type LiveConnectionState,
  type LiveToolApiResponse,
} from "@/lib/liveVoiceClient";
import type {
  ActionFeedItem,
  ApprovalRequest,
  BakeryDatabase,
  DeliveryChallanData,
  InventorySubTab,
  KhataEntry,
  MicMode,
  NudgeLanguage,
  OvernightOrder,
  PendingReadback,
  PromptCardType,
  RegisterTab,
  Retailer,
  ScannedBillDocType,
  StorageBackend,
  Supplier,
  UndoRecord,
  UserRole,
  WastageDisposition,
  WastageEntry,
} from "@/types/bakery";

interface ToolApiResponse<T = Record<string, unknown>> {
  ok: boolean;
  tool?: string;
  latency_ms?: number;
  storageBackend?: StorageBackend;
  result?: T;
  state?: BakeryDatabase;
  error?: string;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function makeFeedId(): string {
  return `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function BakeryDashboard() {
  const [db, setDb] = useState<BakeryDatabase | null>(null);
  const [storageBackend, setStorageBackend] = useState<StorageBackend | null>(
    null
  );
  const [role, setRole] = useState<UserRole>("Dispatch Staff");
  const [connectionState, setConnectionState] =
    useState<LiveConnectionState>("idle");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [pttHeld, setPttHeld] = useState(false);

  const [rnnoiseActive, setRnnoiseActive] = useState(true);
  const [micMode, setMicMode] = useState<MicMode>("Hands-Free");
  const [activePromptCard, setActivePromptCard] =
    useState<PromptCardType>("Credit");
  const [bargeInActive, setBargeInActive] = useState(false);
  const [activeTab, setActiveTab] = useState<RegisterTab>("inventory");
  const [inventorySubTab, setInventorySubTab] =
    useState<InventorySubTab>("raw");

  const [feed, setFeed] = useState<ActionFeedItem[]>([]);
  const [pendingReadback, setPendingReadback] =
    useState<PendingReadback | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerDefaultType, setScannerDefaultType] =
    useState<ScannedBillDocType>("supplier_challan");
  const [nudgeTarget, setNudgeTarget] =
    useState<WhatsAppNudgeModalTarget | null>(null);
  const [dailyPulseOpen, setDailyPulseOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [logBatchOpen, setLogBatchOpen] = useState(false);
  const [dayEndCloseoutOpen, setDayEndCloseoutOpen] = useState(false);
  const [challanTarget, setChallanTarget] =
    useState<DeliveryChallanModalTarget | null>(null);
  const [syncedNowMs, setSyncedNowMs] = useState(0);
  const [morningBriefingOpen, setMorningBriefingOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [activeModel, setActiveModel] = useState<string>(
    process.env.NEXT_PUBLIC_GEMINI_LIVE_MODEL?.trim() || "gemini-3.8-live"
  );
  const [turnCostInr, setTurnCostInr] = useState<string>("₹0.15");
  const [turnCount, setTurnCount] = useState(0);

  const voiceClientRef = useRef<LiveVoiceClient | null>(null);
  const bargeInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const upsertFeedItem = useCallback((item: ActionFeedItem) => {
    setFeed((prev) => {
      const idx = prev.findIndex((p) => p.id === item.id);
      if (idx === -1) return [item, ...prev];
      const next = [...prev];
      next[idx] = item;
      return next;
    });
  }, []);

  const flashBargeIn = useCallback(() => {
    setBargeInActive(true);
    if (bargeInTimerRef.current) {
      clearTimeout(bargeInTimerRef.current);
    }
    bargeInTimerRef.current = setTimeout(() => {
      setBargeInActive(false);
    }, 2200);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = (await res.json()) as ToolApiResponse;
      if (data.ok && data.state) {
        setDb(data.state);
        setSyncedNowMs(Date.now());
      }
      if (data.storageBackend) {
        setStorageBackend(data.storageBackend);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/state", { cache: "no-store" })
      .then((res) => res.json() as Promise<ToolApiResponse>)
      .then((data) => {
        if (cancelled) return;
        if (data.ok && data.state) {
          setDb(data.state);
          setSyncedNowMs(Date.now());
          if (data.storageBackend) {
            setStorageBackend(data.storageBackend);
          }
          if (typeof data.latency_ms === "number") {
            setLatencyMs(data.latency_ms);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to fetch bakery state", err);
      });

    fetch("/api/live-token", { cache: "no-store" })
      .then(
        (res) =>
          res.json() as Promise<{
            ok: boolean;
            model?: string;
            error?: string;
          }>
      )
      .then((data) => {
        if (cancelled) return;
        if (data.model) {
          setActiveModel(data.model);
        }
      })
      .catch(() => {
        // Ignore initial live-token probe failure
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setSyncedNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // Build singleton LiveVoiceClient lazily and clean up on unmount
  useEffect(() => {
    const client = new LiveVoiceClient({
      onStateChange: (nextState, errorMessage) => {
        setConnectionState(nextState);
        if (nextState === "error") {
          setConnectionError(errorMessage ?? "Voice connection failed.");
        } else if (nextState === "connecting" || nextState === "listening") {
          setConnectionError(null);
        }
        if (nextState === "idle" || nextState === "error") {
          setPttHeld(false);
          setMicLevel(0);
        }
      },
      onModelConnected: (model) => {
        setActiveModel(model);
      },
      onMicLevel: (level) => {
        setMicLevel(level);
      },
      onBargeIn: (source) => {
        flashBargeIn();
        upsertFeedItem({
          id: makeFeedId(),
          tool: "barge_in_interrupt",
          title:
            source === "voice"
              ? "Barge-In · Voice Interruption"
              : "Barge-In · Audio Queue Flushed",
          summary:
            "Stopped active assistant speech immediately so staff can speak.",
          status: "awaiting_confirmation",
          timestamp: formatTimeNow(),
        });
      },
      onTranscript: (speaker, text) => {
        upsertFeedItem({
          id: makeFeedId(),
          tool: speaker === "user" ? "voice_input" : "voice_output",
          title:
            speaker === "user"
              ? "Staff Voice Transcript"
              : "Assistant Spoken Reply",
          summary: text,
          status: "committed",
          timestamp: formatTimeNow(),
        });
      },
      onToolCallStart: (call: FunctionCall) => {
        const feedId = makeFeedId();
        const toolName = call.name || "bakery_tool";
        upsertFeedItem({
          id: feedId,
          tool: toolName,
          title: `Live Voice Tool · ${toolName}`,
          summary: `Executing ${toolName} with ${JSON.stringify(
            call.args ?? {}
          )}`,
          status: "running",
          timestamp: formatTimeNow(),
        });
        return feedId;
      },
      onToolCallResult: (
        feedId: string,
        call: FunctionCall,
        res: LiveToolApiResponse
      ) => {
        const toolName = call.name || "bakery_tool";
        if (res.state) {
          setDb(res.state);
          setSyncedNowMs(Date.now());
        } else {
          void refreshState();
        }

        const result = (res.result ?? {}) as Record<string, unknown>;
        let status: ActionFeedItem["status"] = res.ok ? "committed" : "blocked";
        let title = res.ok
          ? `Voice Tool Completed · ${toolName}`
          : `Voice Tool Failed · ${toolName}`;
        let summary = res.error ?? "Completed.";

        if (
          (toolName === "listAllInventory" ||
            toolName === "checkItemStock" ||
            toolName === "getInventoryStatus") &&
          res.ok
        ) {
          const items = Array.isArray(result.items)
            ? (result.items as {
                name?: string;
                category?: string;
                qty_in_stock?: number;
                sellableQuantity?: number;
                expiredQuantity?: number;
                unit?: string;
              }[])
            : [];
          const query = result.query ? String(result.query) : "All Stock";
          title =
            toolName === "listAllInventory"
              ? `All Inventory (${items.length} items)`
              : `Item Stock · ${query}`;
          summary =
            items.length > 0
              ? items
                  .slice(0, 4)
                  .map((i) => {
                    const sellable = Number(
                      i.sellableQuantity ?? i.qty_in_stock ?? 0
                    );
                    const expired = Number(i.expiredQuantity ?? 0);
                    const unit = String(i.unit ?? "");
                    return expired > 0
                      ? `${String(i.name ?? "")}: ${sellable} sellable ${unit} (${expired} expired awaiting closeout)`
                      : `${String(i.name ?? "")}: ${sellable} ${unit}`;
                  })
                  .join(" · ") + (items.length > 4 ? ` (+${items.length - 4} more)` : "")
              : `No inventory item matched "${query}".`;
          setActiveTab("inventory");
          if (items.length === 1 && items[0].category === "baked_product") {
            setInventorySubTab("baked");
          } else if (items.length === 1 && items[0].category === "raw_material") {
            setInventorySubTab("raw");
          }
        } else if (
          (toolName === "checkPartyBalance" || toolName === "getPartyBalance") &&
          res.ok
        ) {
          const parties = Array.isArray(result.parties)
            ? (result.parties as {
                name?: string;
                role?: string;
                pending_balance_inr?: number;
              }[])
            : [];
          const query = result.query ? String(result.query) : "All Parties";
          title = `Party Balance · ${query}`;
          summary =
            parties.length > 0
              ? parties
                  .slice(0, 3)
                  .map(
                    (p) =>
                      `${String(p.name ?? "")}: ₹${Number(
                        p.pending_balance_inr ?? 0
                      ).toLocaleString("en-IN")} (${
                        p.role === "supplier" ? "To Pay" : "To Collect"
                      })`
                  )
                  .join(" · ")
              : `No retailer or supplier matched "${query}".`;
          if (parties.length > 0) {
            setActiveTab(
              parties[0].role === "supplier" ? "suppliers" : "retailers"
            );
          }
        } else if (
          (toolName === "getFinancialOverview" ||
            toolName === "getPendingPaymentsSummary") &&
          res.ok
        ) {
          const rec = Number(result.total_receivables_inr ?? 0);
          const pay = Number(result.total_payables_inr ?? 0);
          const bills = Number(result.total_unpaid_bills_inr ?? 0);
          title = "Financial Overview";
          summary = `To Collect: ₹${rec.toLocaleString(
            "en-IN"
          )} · To Pay Suppliers: ₹${pay.toLocaleString(
            "en-IN"
          )} · Due Bills: ₹${bills.toLocaleString("en-IN")}.`;
          setActiveTab("khata");
        } else if (toolName === "getDailyProfitAndCashflowPulse" && res.ok) {
          const sales = Number(result.todaysGrossSalesInr ?? 0);
          const collected = Number(result.cashCollectedTodayInr ?? 0);
          const outflows = Number(result.todaysOutflowsInr ?? 0);
          const net = Number(result.netDailyCashflowInr ?? 0);
          const margin = Number(result.estimatedGrossMarginInr ?? 0);
          const marginPct = Number(result.estimatedGrossMarginPct ?? 0);
          title = "Owner Daily Profit & Cashflow Pulse";
          summary = `Today Sales: ₹${sales.toLocaleString(
            "en-IN"
          )} · Collected: ₹${collected.toLocaleString(
            "en-IN"
          )} · Outflows: ₹${outflows.toLocaleString(
            "en-IN"
          )} · Net Flow: ${net >= 0 ? "+" : "-"}₹${Math.abs(net).toLocaleString(
            "en-IN"
          )} · Est. Margin: ₹${margin.toLocaleString("en-IN")} (${marginPct}%).`;
          setActiveTab("khata");
          setDailyPulseOpen(true);
        } else if (toolName === "getGstAndAccountantSummary" && res.ok) {
          const taxable = Number(result.taxableOutwardSalesInr ?? 0);
          const exempt = Number(result.exemptOutwardSalesInr ?? 0);
          const gst = Number(result.totalGstTaxInr ?? 0);
          const stockVal = Number(result.closingInventoryValuationInr ?? 0);
          title = "GST & Accountant CSV Summary Ready";
          summary = `Taxable Sales (5%): ₹${taxable.toLocaleString(
            "en-IN"
          )} · Exempt (0%): ₹${exempt.toLocaleString(
            "en-IN"
          )} · Total GST: ₹${gst.toLocaleString(
            "en-IN"
          )} · Stock Value: ₹${stockVal.toLocaleString("en-IN")}.`;
          setActiveTab("khata");
          setExportModalOpen(true);
        } else if (toolName === "captureOvernightOrder" && res.ok) {
          const order = result.order as OvernightOrder | undefined;
          title = `Overnight Order Queued · ${order?.retailerName ?? ""}`;
          summary = order
            ? `${order.items
                .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
                .join(", ")} (₹${order.totalAmount.toLocaleString(
                "en-IN"
              )}) queued for morning.`
            : "Queued overnight order for tomorrow morning.";
        } else if (toolName === "getMorningBriefing" && res.ok) {
          const count = Number(result.pendingOrderCount ?? 0);
          const pieces = Number(result.totalPieces ?? 0);
          const totalInr = Number(result.totalAmountInr ?? 0);
          const expiredAlerts = Array.isArray(result.expiredAlerts)
            ? (result.expiredAlerts as string[])
            : [];
          title = `Morning Briefing (${count} ${count === 1 ? "order" : "orders"})`;
          summary =
            count > 0
              ? `${pieces} pcs total across ${count} pending orders (₹${totalInr.toLocaleString(
                  "en-IN"
                )}).${expiredAlerts.length > 0 ? ` ${expiredAlerts.join(" ")}` : ""}`
              : "No pending overnight orders in queue.";
        } else if (toolName === "dispatchOvernightOrders" && res.ok) {
          const count = Number(result.dispatchedCount ?? 0);
          const pieces = Number(result.totalPieces ?? 0);
          const totalInr = Number(result.totalAmountInr ?? 0);
          title =
            count > 0
              ? `Morning Dispatch Committed (${count} ${
                  count === 1 ? "order" : "orders"
                })`
              : "No Pending Overnight Orders";
          summary =
            count > 0
              ? `Deducted ${pieces} pcs from Baked Products and posted ₹${totalInr.toLocaleString(
                  "en-IN"
                )} to Retailers & Khata.`
              : "All overnight orders were already dispatched.";
          if (count > 0) {
            setActiveTab("khata");
          }
        } else if (toolName === "check_stock_and_credit") {
          if (result.status === "BLOCKED") {
            status = "blocked";
            title = `Credit Blocked · ${String(result.buyer_name ?? "")}`;
            summary = String(result.reason ?? "Blocked by Khata rules.");
            setActiveTab("retailers");
          } else if (result.status === "OK") {
            status = "awaiting_confirmation";
            title = `Credit Verified · ${String(result.buyer_name ?? "")}`;
            summary = `${String(result.qty ?? "")} ${String(
              result.unit ?? "pcs"
            )} ${String(result.item_name ?? "")} = ₹${Number(
              result.amount_inr ?? 0
            ).toLocaleString("en-IN")} (awaiting spoken confirmation).`;
            setActiveTab("retailers");
          }
        } else if (toolName === "request_owner_approval") {
          status = res.ok ? "awaiting_confirmation" : "blocked";
          title = "Sent to Owner Approval Queue";
          summary =
            "Pending exception added to the Owner Approval Queue card.";
          setActiveTab("retailers");
        } else if (toolName === "commit_credit_sale" && res.ok) {
          setPendingReadback(null);
          title = "Credit Sale Committed";
          summary = "Updated Retailers receivable balance, Khata, and Baked Products stock.";
          setActiveTab("retailers");
        } else if (toolName === "log_stock_or_payment" && res.ok) {
          const actionType = String(result.action_type ?? "");
          if (actionType === "supplier_stock_in") {
            title = `Raw Stock-In · ${String(result.item_name ?? "")}`;
            summary = `Added +${String(result.qty ?? "")} ${String(
              result.unit ?? ""
            )} from ${String(result.party_name ?? "")}.`;
            setActiveTab("inventory");
            setInventorySubTab("raw");
          } else if (actionType === "baked_batch_in") {
            title = `Baked Batch Added · ${String(result.item_name ?? "")}`;
            summary = `Added +${String(result.qty ?? "")} ${String(
              result.unit ?? ""
            )} to Baked Products.`;
            setActiveTab("inventory");
            setInventorySubTab("baked");
          } else if (actionType === "counter_sale") {
            title = `Counter Sale · ${String(result.item_name ?? "")}`;
            summary = `Sold -${String(result.qty ?? "")} ${String(
              result.unit ?? ""
            )} for ₹${Number(result.amount_inr ?? 0).toLocaleString("en-IN")}.`;
            setActiveTab("inventory");
            setInventorySubTab("baked");
          } else if (actionType === "counter_collection") {
            title = "EOD Counter Collection Logged";
            summary = `Added +₹${Number(
              result.amount_inr ?? 0
            ).toLocaleString("en-IN")} Money In to Khata.`;
            setActiveTab("khata");
          } else if (
            actionType === "supplier_payment" ||
            actionType === "b2b_payment"
          ) {
            title = `Payment Logged · ${String(result.party_name ?? "")}`;
            summary = `Recorded ₹${Number(
              result.amount_inr ?? 0
            ).toLocaleString("en-IN")} via ${String(
              result.mode ?? "UPI"
            )} in Khata.`;
            setActiveTab("khata");
          }
        } else if (toolName === "log_or_check_utility_bill" && res.ok) {
          title = "Utility Bills Checked / Updated";
          summary =
            result.action === "check"
              ? `Total due: ₹${Number(
                  result.total_due_inr ?? 0
                ).toLocaleString("en-IN")}.`
              : "Updated utility bill status and Khata.";
          setActiveTab("bills");
        } else if (toolName === "undo_last_action" && res.ok) {
          const rec = result.undone_record as UndoRecord | undefined;
          title = "Last Action Undone";
          summary = rec?.summary ?? "Reversed last committed action.";
        } else if (toolName === "prepareWhatsAppNudge" && res.ok) {
          const retailerName = String(result.retailerName ?? "");
          const buyerId = String(result.buyerId ?? "");
          const balanceInr = Number(result.balanceInr ?? 0);
          const phone = String(result.phone ?? "");
          const recentItemsSummary = String(result.recentItemsSummary ?? "");
          const creditPeriodDays =
            result.creditPeriodDays !== undefined
              ? Number(result.creditPeriodDays)
              : undefined;
          const daysElapsed =
            result.daysElapsed !== undefined
              ? Number(result.daysElapsed)
              : undefined;
          const daysRemaining =
            result.daysRemaining !== undefined
              ? Number(result.daysRemaining)
              : undefined;
          const bakeryUpiId =
            typeof result.bakeryUpiId === "string"
              ? result.bakeryUpiId
              : res.state?.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID;
          const langRaw = String(result.language ?? "kn");
          const language: NudgeLanguage =
            langRaw === "hi" || langRaw === "en" ? langRaw : "kn";
          const initialMessage = String(result.message ?? "");

          title = `WhatsApp Nudge Ready · ${retailerName}`;
          summary = `Prepared ${
            language === "kn" ? "Kannada" : language === "hi" ? "Hindi" : "English"
          } Khata reminder for ₹${balanceInr.toLocaleString(
            "en-IN"
          )} with UPI link and opened preview modal.`;
          setActiveTab("retailers");
          setNudgeTarget({
            buyerId,
            retailerName,
            balanceInr,
            phone,
            recentItemsSummary,
            language,
            creditPeriodDays,
            daysElapsed,
            daysRemaining,
            bakeryUpiId,
            initialMessage,
            openedAt: Date.now(),
          });
        } else if (toolName === "getCreditReminders" && res.ok) {
          const retNudges = Array.isArray(result.retailersDueForNudge)
            ? (result.retailersDueForNudge as Array<Record<string, unknown>>)
            : [];
          const supAlerts = Array.isArray(result.supplierPaymentReminders)
            ? (result.supplierPaymentReminders as Array<Record<string, unknown>>)
            : [];
          title = `15-Day Credit Reminders (${retNudges.length} Collect · ${supAlerts.length} Pay)`;
          summary = `Retailer nudges due: ${
            retNudges.length > 0
              ? retNudges
                  .map(
                    (r) =>
                      `${String(r.name ?? "")} (₹${Number(
                        r.balanceInr ?? 0
                      ).toLocaleString("en-IN")}, ${String(
                        r.shortLabel ?? ""
                      )})`
                  )
                  .join(" · ")
              : "None"
          }. Supplier dues ≤5d: ${
            supAlerts.length > 0
              ? supAlerts
                  .map(
                    (s) =>
                      `${String(s.name ?? "")} (₹${Number(
                        s.balanceInr ?? 0
                      ).toLocaleString("en-IN")}, ${String(
                        s.shortLabel ?? ""
                      )})`
                  )
                  .join(" · ")
              : "None"
          }.`;
          setActiveTab(supAlerts.length > 0 ? "suppliers" : "retailers");
        } else if (toolName === "logProductionBatch" && res.ok) {
          const item = String(result.itemName ?? "");
          const qty = Number(result.quantityProduced ?? 0);
          const unit = String(result.unit ?? "pcs");
          const newQty = Number(result.newBakedQtyInStock ?? 0);
          const deducted = Array.isArray(result.deductedIngredients)
            ? (result.deductedIngredients as Array<Record<string, unknown>>)
            : [];
          const deductedText = deducted
            .map(
              (d) =>
                `${String(d.deductedStockQty ?? "")} ${String(
                  d.stockUnit ?? ""
                )} ${String(d.matchedRawItemName ?? d.ingredientName ?? "")}`
            )
            .join(", ");
          title = `Production Batch Logged · +${qty} ${unit} ${item}`;
          summary = `New stock: ${newQty} ${unit}.${
            deductedText ? ` Auto-deducted: ${deductedText}.` : ""
          }`;
          setActiveTab("inventory");
          setInventorySubTab("baked");
        } else if (toolName === "generateDeliveryChallan" && res.ok) {
          const challan = result.challan as DeliveryChallanData | undefined;
          if (challan) {
            title = `Delivery Challan Ready · ${challan.partyName}`;
            summary = `${challan.challanNumber} for ₹${challan.grandTotalInr.toLocaleString(
              "en-IN"
            )} (CGST ₹${challan.cgstTotalInr.toFixed(
              2
            )} + SGST ₹${challan.sgstTotalInr.toFixed(2)}) opened on screen.`;
            setActiveTab("retailers");
            setChallanTarget({
              partyName: challan.partyName,
              phone: challan.phone,
              dateIst: challan.dateIst,
              paymentStatus: challan.paymentStatus,
              challanNumber: challan.challanNumber,
              items: challan.items.map((i) => ({
                itemName: i.itemName,
                quantity: i.quantity,
                unit: i.unit,
                unitRateInr: i.unitRateInr,
              })),
              notes: challan.notes,
              openedAt: Date.now(),
            });
          }
        } else if (toolName === "recordDayEndCloseout" && res.ok) {
          const entry = result.wastageEntry as WastageEntry | undefined;
          const newQty = Number(result.newQtyInStock ?? 0);
          if (entry) {
            const isWastage = entry.disposition === "wastage_spoiled";
            title = isWastage
              ? `Day-End Wastage · -${entry.quantity} ${entry.unit} ${entry.itemName}`
              : `Day-End Clearance · ${entry.quantity} ${entry.unit} ${entry.itemName}`;
            summary = isWastage
              ? `Write-off ₹${entry.estimatedCostLossInr.toLocaleString(
                  "en-IN"
                )} cost loss. Remaining stock: ${newQty} ${entry.unit}.`
              : `Clearance recovered +₹${entry.recoveredAmountInr.toLocaleString(
                  "en-IN"
                )} to Khata. Remaining stock: ${newQty} ${entry.unit}.`;
          }
          setActiveTab("inventory");
          setInventorySubTab("baked");
        }

        upsertFeedItem({
          id: feedId,
          tool: toolName,
          title,
          summary,
          status,
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      },
      onTelemetry: ({ latencyMs: nextLatency, turnCostInr: nextCost, incrementTurn }) => {
        if (typeof nextLatency === "number") {
          setLatencyMs(nextLatency);
        }
        if (nextCost) {
          setTurnCostInr(nextCost);
        }
        if (incrementTurn) {
          setTurnCount((c) => c + 1);
        }
      },
    });

    voiceClientRef.current = client;

    return () => {
      if (bargeInTimerRef.current) {
        clearTimeout(bargeInTimerRef.current);
      }
      void client.disconnect();
      voiceClientRef.current = null;
    };
  }, [flashBargeIn, refreshState, upsertFeedItem]);

  // Spacebar Push-to-Talk support when connected in Hold-to-Talk mode
  useEffect(() => {
    const isConnected =
      connectionState === "listening" || connectionState === "speaking";
    if (!isConnected || micMode !== "Hold-to-Talk") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      e.preventDefault();
      setPttHeld(true);
      voiceClientRef.current?.setPushToTalkActive(true);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      setPttHeld(false);
      voiceClientRef.current?.setPushToTalkActive(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [connectionState, micMode]);

  const handleMicClick = async () => {
    const client = voiceClientRef.current;
    if (!client) return;

    if (
      connectionState === "listening" ||
      connectionState === "speaking"
    ) {
      await client.disconnect();
      return;
    }

    if (connectionState === "connecting") return;

    await client.connect({
      role,
      activePromptCard,
      micMode,
      rnnoiseActive,
    });
  };

  const handleToggleRnnoise = () => {
    setRnnoiseActive((prev) => {
      const next = !prev;
      void voiceClientRef.current?.setNoiseFilter(next);
      return next;
    });
  };

  const handleToggleMicMode = () => {
    setMicMode((prev) => {
      const next = prev === "Hands-Free" ? "Hold-to-Talk" : "Hands-Free";
      setPttHeld(false);
      voiceClientRef.current?.setMicMode(next);
      return next;
    });
  };

  const handleTriggerBargeIn = () => {
    if (voiceClientRef.current) {
      voiceClientRef.current.manualInterrupt();
    } else {
      flashBargeIn();
    }
  };

  const callTool = useCallback(
    async <T extends Record<string, unknown>>(
      tool: string,
      args: Record<string, unknown> = {}
    ): Promise<ToolApiResponse<T>> => {
      const res = await fetch("/api/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool, args }),
      });
      const data = (await res.json()) as ToolApiResponse<T>;
      if (typeof data.latency_ms === "number") {
        setLatencyMs(data.latency_ms);
      }
      if (data.state) {
        setDb(data.state);
        setSyncedNowMs(Date.now());
      }
      return data;
    },
    []
  );

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      const data = (await res.json()) as ToolApiResponse;
      if (data.ok && data.state) {
        setDb(data.state);
        setSyncedNowMs(Date.now());
        if (data.storageBackend) {
          setStorageBackend(data.storageBackend);
        }
        setPendingReadback(null);
        setBargeInActive(false);
        setTurnCount(0);
        if (typeof data.latency_ms === "number") {
          setLatencyMs(data.latency_ms);
        }
        setFeed([
          {
            id: makeFeedId(),
            tool: "reset_demo_data",
            title: "Demo Database Reset",
            summary:
              "Re-seeded Raw Materials, Baked Products, Suppliers, Retailers (Ramesh Cafe 18d overdue), Khata cashbook, and Utility Bills.",
            status: "committed",
            latency_ms: data.latency_ms,
            timestamp: formatTimeNow(),
          },
        ]);
      }
    } finally {
      setIsResetting(false);
    }
  };

  const handleRunDemoCommand = async (cmd: DemoCommand) => {
    if (isBusy) return;
    setIsBusy(true);
    setActivePromptCard(cmd.promptCard);
    setTurnCount((c) => c + 1);

    try {
      if (cmd.id === "ramesh_buns") {
        const checkId = makeFeedId();
        upsertFeedItem({
          id: checkId,
          tool: "check_stock_and_credit",
          title: "Checking Credit & Baked Stock · Ramesh Cafe",
          summary: "Evaluating 50 pcs Buns credit order against Khata rules...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const checkRes = await callTool<{
          status: "OK" | "BLOCKED";
          reason?: string;
          amount_inr: number;
          overdue_days?: number;
        }>("check_stock_and_credit", {
          buyer_name: "Ramesh Cafe",
          item_name: "Buns",
          qty: 50,
        });

        const checkResult = checkRes.result;
        upsertFeedItem({
          id: checkId,
          tool: "check_stock_and_credit",
          title:
            checkResult?.status === "BLOCKED"
              ? "Credit Dispatch Blocked · Ramesh Cafe"
              : "Credit Check Passed · Ramesh Cafe",
          summary:
            checkResult?.reason ??
            `Amount ₹${checkResult?.amount_inr ?? 750} verified.`,
          status: checkResult?.status === "BLOCKED" ? "blocked" : "committed",
          latency_ms: checkRes.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            amount: `₹${checkResult?.amount_inr ?? 750}`,
            ...(checkResult?.overdue_days !== undefined
              ? { alert: `${checkResult.overdue_days}d overdue` }
              : {}),
          },
        });

        if (checkResult?.status === "BLOCKED") {
          const reqId = makeFeedId();
          upsertFeedItem({
            id: reqId,
            tool: "request_owner_approval",
            title: "Escalating to Owner Approval Queue",
            summary: "Creating pending exception request for Bakery Owner...",
            status: "running",
            timestamp: formatTimeNow(),
          });

          const appRes = await callTool("request_owner_approval", {
            buyer_name: "Ramesh Cafe",
            item_name: "Buns",
            qty: 50,
            reason:
              checkResult.reason ?? "Overdue balance >15-day credit cycle",
          });

          upsertFeedItem({
            id: reqId,
            tool: "request_owner_approval",
            title: "Sent to Owner Approval Queue",
            summary:
              "Ramesh Cafe (50 Buns · ₹750) pinned in Owner Exceptions for Approve / Reject.",
            status: appRes.ok ? "awaiting_confirmation" : "blocked",
            latency_ms: appRes.latency_ms,
            timestamp: formatTimeNow(),
            meta: { queue: "pending" },
          });
          setActiveTab("retailers");
        }
      } else if (cmd.id === "ganesh_puffs") {
        const checkId = makeFeedId();
        upsertFeedItem({
          id: checkId,
          tool: "check_stock_and_credit",
          title: "Checking Credit & Baked Stock · Ganesh Tea Stall",
          summary: "Evaluating 30 pcs Paneer Puff credit order...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const checkRes = await callTool<{
          status: "OK" | "BLOCKED";
          reason?: string;
          buyer_name: string;
          item_name: string;
          qty: number;
          unit?: string;
          unit_price_inr?: number;
          amount_inr: number;
          projected_balance_inr?: number;
        }>("check_stock_and_credit", {
          buyer_name: "Ganesh Tea Stall",
          item_name: "Paneer Puff",
          qty: 30,
        });

        const r = checkRes.result;
        if (checkRes.ok && r?.status === "OK") {
          const spoken = `Confirming ₹${r.amount_inr.toLocaleString(
            "en-IN"
          )} credit for ${r.buyer_name}: ${r.qty} ${r.unit ?? "pcs"} ${
            r.item_name
          }. New balance to collect will be ₹${(
            r.projected_balance_inr ?? 0
          ).toLocaleString("en-IN")}. Say "Confirm" or tap Confirm.`;

          setPendingReadback({
            id: checkId,
            buyer_name: r.buyer_name,
            item_name: r.item_name,
            qty: r.qty,
            unit: r.unit ?? "pcs",
            unit_price_inr: r.unit_price_inr ?? 25,
            amount_inr: r.amount_inr,
            projected_balance_inr: r.projected_balance_inr ?? r.amount_inr,
            spoken_prompt: spoken,
          });

          upsertFeedItem({
            id: checkId,
            tool: "check_stock_and_credit",
            title: "Read-Back Ready · Ganesh Tea Stall",
            summary:
              "Baked stock & credit cycle verified. Awaiting spoken read-back confirmation before committing.",
            status: "awaiting_confirmation",
            latency_ms: checkRes.latency_ms,
            timestamp: formatTimeNow(),
            meta: {
              qty: `${r.qty} ${r.unit ?? "pcs"}`,
              amount: `₹${r.amount_inr.toLocaleString("en-IN")}`,
            },
          });
        } else {
          upsertFeedItem({
            id: checkId,
            tool: "check_stock_and_credit",
            title: "Dispatch Blocked · Ganesh Tea Stall",
            summary: r?.reason ?? checkRes.error ?? "Validation failed.",
            status: "blocked",
            latency_ms: checkRes.latency_ms,
            timestamp: formatTimeNow(),
          });
        }
      } else if (cmd.id === "lakshmi_maida") {
        const feedId = makeFeedId();
        upsertFeedItem({
          id: feedId,
          tool: "log_stock_or_payment",
          title: "Logging Raw Material Delivery · Sri Lakshmi Traders",
          summary: "Adding 5 bags Maida 50kg to Raw Materials & Payable...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const res = await callTool<{
          party_name: string;
          item_name: string;
          qty: number;
          unit: string;
          new_qty_in_stock: number;
          added_value_inr: number;
        }>("log_stock_or_payment", {
          action_type: "supplier_stock_in",
          party_name: "Sri Lakshmi Traders",
          item_or_mode: "Maida 50kg",
          qty_or_amount: 5,
        });

        if (res.ok && res.result) {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: "Raw Stock-In Committed · Maida 50kg",
            summary: `Received +${res.result.qty} ${res.result.unit} from ${res.result.party_name}. Raw stock is now ${res.result.new_qty_in_stock} ${res.result.unit}.`,
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
            meta: {
              stock: `${res.result.new_qty_in_stock} ${res.result.unit}`,
              payable_added: `+₹${res.result.added_value_inr.toLocaleString("en-IN")}`,
            },
          });
          setActiveTab("inventory");
          setInventorySubTab("raw");
        } else {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: "Stock-In Failed",
            summary: res.error ?? "Unable to log supplier stock.",
            status: "blocked",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
          });
        }
      } else if (cmd.id === "check_bills") {
        const feedId = makeFeedId();
        upsertFeedItem({
          id: feedId,
          tool: "log_or_check_utility_bill",
          title: "Checking Due Utility Bills",
          summary: "Querying BESCOM, BWSSB, Shop Rent & Fibernet status...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const res = await callTool<{
          due_bills: { name: string; amount_inr: number; due_date: string }[];
          total_due_inr: number;
        }>("log_or_check_utility_bill", {
          bill_name: "",
          action: "check",
        });

        if (res.ok && res.result) {
          const summaryList = res.result.due_bills
            .map(
              (b) =>
                `${b.name} (₹${b.amount_inr.toLocaleString("en-IN")}, due ${
                  b.due_date
                })`
            )
            .join(" · ");

          upsertFeedItem({
            id: feedId,
            tool: "log_or_check_utility_bill",
            title: `${res.result.due_bills.length} Utility Bills Due`,
            summary:
              summaryList || "All utility bills are paid up to date.",
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
            meta: {
              total_due: `₹${res.result.total_due_inr.toLocaleString("en-IN")}`,
            },
          });
          setActiveTab("bills");
        }
      } else if (cmd.id === "eod_counter_sales") {
        const feedId = makeFeedId();
        upsertFeedItem({
          id: feedId,
          tool: "log_stock_or_payment",
          title: "Logging EOD Counter Collection",
          summary: "Recording ₹12,500 walk-in bakery counter sales in Khata...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const res = await callTool<{
          party_name: string;
          amount_inr: number;
          entry: { txn_id: string };
        }>("log_stock_or_payment", {
          action_type: "counter_collection",
          party_name: "Counter Collection",
          item_or_mode: "Cash",
          qty_or_amount: 12500,
        });

        if (res.ok && res.result) {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: "EOD Counter Collection Logged",
            summary: `Added +₹${res.result.amount_inr.toLocaleString(
              "en-IN"
            )} Money In to Khata cashbook.`,
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
            meta: {
              txn: res.result.entry.txn_id,
              amount: `+₹${res.result.amount_inr.toLocaleString("en-IN")}`,
            },
          });
          setActiveTab("khata");
        } else {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: "Counter Collection Failed",
            summary: res.error ?? "Unable to log counter collection.",
            status: "blocked",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
          });
        }
      } else if (cmd.id === "pay_lakshmi_supplier") {
        const feedId = makeFeedId();
        upsertFeedItem({
          id: feedId,
          tool: "log_stock_or_payment",
          title: "Recording Supplier Payment · Sri Lakshmi Traders",
          summary: "Paying ₹8,000 against payable & logging Khata OUT...",
          status: "running",
          timestamp: formatTimeNow(),
        });

        const res = await callTool<{
          party_name: string;
          amount_inr: number;
          remaining_payable_inr: number;
          entry: { txn_id: string };
        }>("log_stock_or_payment", {
          action_type: "supplier_payment",
          party_name: "Sri Lakshmi Traders",
          item_or_mode: "UPI",
          qty_or_amount: 8000,
        });

        if (res.ok && res.result) {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: `Supplier Paid · ${res.result.party_name}`,
            summary: `Paid ₹${res.result.amount_inr.toLocaleString(
              "en-IN"
            )} via UPI. Remaining payable: ₹${res.result.remaining_payable_inr.toLocaleString(
              "en-IN"
            )}.`,
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
            meta: {
              txn: res.result.entry.txn_id,
              to_pay: `₹${res.result.remaining_payable_inr.toLocaleString(
                "en-IN"
              )}`,
            },
          });
          setActiveTab("khata");
        } else {
          upsertFeedItem({
            id: feedId,
            tool: "log_stock_or_payment",
            title: "Supplier Payment Failed",
            summary: res.error ?? "Unable to log supplier payment.",
            status: "blocked",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
          });
        }
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmReadback = async () => {
    if (!pendingReadback || isBusy) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const current = pendingReadback;
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "commit_credit_sale",
      title: `Committing Credit Sale · ${current.buyer_name}`,
      summary: `Writing ${current.qty} ${current.unit} ${current.item_name} (₹${current.amount_inr}) to Retailers & Khata...`,
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        entry: { txn_id: string; amount_inr: number };
        item: { qty_in_stock: number; unit: string };
        buyer: { current_balance_inr: number };
      }>("commit_credit_sale", {
        buyer_name: current.buyer_name,
        item_name: current.item_name,
        qty: current.qty,
      });

      if (res.ok && res.result) {
        setPendingReadback(null);
        upsertFeedItem({
          id: feedId,
          tool: "commit_credit_sale",
          title: `Credit Sale Committed · ${current.buyer_name}`,
          summary: `Logged ₹${res.result.entry.amount_inr.toLocaleString(
            "en-IN"
          )}. To collect: ₹${res.result.buyer.current_balance_inr.toLocaleString(
            "en-IN"
          )}; baked stock left: ${res.result.item.qty_in_stock} ${
            res.result.item.unit
          }.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            txn: res.result.entry.txn_id,
            to_collect: `₹${res.result.buyer.current_balance_inr.toLocaleString(
              "en-IN"
            )}`,
          },
        });
        setActiveTab("retailers");
      } else {
        upsertFeedItem({
          id: feedId,
          tool: "commit_credit_sale",
          title: "Commit Failed",
          summary: res.error ?? "Unable to commit credit sale.",
          status: "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelReadback = () => {
    if (!pendingReadback) return;
    const cancelled = pendingReadback;
    setPendingReadback(null);
    upsertFeedItem({
      id: makeFeedId(),
      tool: "spoken_readback_cancelled",
      title: `Read-Back Cancelled · ${cancelled.buyer_name}`,
      summary: `Aborted ${cancelled.qty} ${cancelled.unit} ${cancelled.item_name} (₹${cancelled.amount_inr}) before committing.`,
      status: "blocked",
      timestamp: formatTimeNow(),
    });
  };

  const handleResolveApproval = async (
    request: ApprovalRequest,
    decision: "approved" | "rejected"
  ) => {
    if (isBusy) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "resolve_approval",
      title: `${decision === "approved" ? "Approving" : "Rejecting"} · ${
        request.buyer_name
      }`,
      summary:
        decision === "approved"
          ? "Owner override granted — committing credit sale and updating Baked Products & Khata..."
          : "Marking exception request as rejected...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        request: ApprovalRequest;
        entry: { txn_id: string; amount_inr: number } | null;
      }>("resolve_approval", {
        request_id: request.request_id,
        decision,
      });

      if (res.ok && res.result) {
        upsertFeedItem({
          id: feedId,
          tool:
            decision === "approved"
              ? "commit_credit_sale"
              : "resolve_approval",
          title:
            decision === "approved"
              ? `Owner Approved & Committed · ${request.buyer_name}`
              : `Owner Rejected · ${request.buyer_name}`,
          summary:
            decision === "approved"
              ? `Committed ${request.qty} ${request.item_name} (₹${request.amount_inr.toLocaleString(
                  "en-IN"
                )}) to Retailers & Khata, and deducted Baked Products stock.`
              : `Rejected ${request.qty} ${request.item_name} credit request.`,
          status: decision === "approved" ? "committed" : "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: res.result.entry
            ? { txn: res.result.entry.txn_id }
            : { status: "rejected" },
        });
      } else {
        upsertFeedItem({
          id: feedId,
          tool: "resolve_approval",
          title: "Approval Resolution Failed",
          summary: res.error ?? "Unable to resolve request.",
          status: "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleUndoLastAction = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "undo_last_action",
      title: "Undoing Last Action",
      summary: "Reversing inventory, payables/receivables, and Khata entry...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        undone_record: UndoRecord;
        undone_entry: { txn_id: string; amount_inr: number } | null;
      }>("undo_last_action");

      if (res.ok && res.result) {
        const rec = res.result.undone_record;
        upsertFeedItem({
          id: feedId,
          tool: "undo_last_action",
          title: "Last Action Undone",
          summary: rec.summary,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            kind: rec.kind,
            ...(rec.txn_id ? { reversed_txn: rec.txn_id } : {}),
            ...(rec.amount_inr
              ? { amount: `₹${rec.amount_inr.toLocaleString("en-IN")}` }
              : {}),
          },
        });
      } else {
        upsertFeedItem({
          id: feedId,
          tool: "undo_last_action",
          title: "Nothing to Undo",
          summary: res.error ?? "No committed actions remain to undo.",
          status: "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handlePayBill = async (billName: string) => {
    if (isBusy) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    try {
      const res = await callTool<{
        bill: { name: string; amount_inr: number };
      }>("log_or_check_utility_bill", {
        bill_name: billName,
        action: "pay",
      });

      if (res.ok && res.result) {
        upsertFeedItem({
          id: feedId,
          tool: "log_or_check_utility_bill",
          title: `Utility Bill Paid · ${res.result.bill.name}`,
          summary: `Marked ₹${res.result.bill.amount_inr.toLocaleString(
            "en-IN"
          )} as paid and logged Money Out in Khata.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleCaptureOvernightOrder = async (payload: {
    retailerName: string;
    items: { itemName: string; quantity: number }[];
    language: string;
  }): Promise<boolean> => {
    if (isBusy) return false;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "captureOvernightOrder",
      title: `Queuing Overnight Order · ${payload.retailerName}`,
      summary: "Saving pending_morning order to Cloud Firestore...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{ order: OvernightOrder }>(
        "captureOvernightOrder",
        {
          retailerName: payload.retailerName,
          items: payload.items,
          language: payload.language,
          source: "desk",
        }
      );

      if (res.ok && res.result?.order) {
        const ord = res.result.order;
        upsertFeedItem({
          id: feedId,
          tool: "captureOvernightOrder",
          title: `Overnight Order Queued · ${ord.retailerName}`,
          summary: `${ord.items
            .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
            .join(", ")} (₹${ord.totalAmount.toLocaleString(
            "en-IN"
          )}) queued as pending_morning.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            source: "desk",
            amount: `₹${ord.totalAmount.toLocaleString("en-IN")}`,
          },
        });
        return true;
      }

      upsertFeedItem({
        id: feedId,
        tool: "captureOvernightOrder",
        title: "Overnight Order Failed",
        summary: res.error ?? "Unable to save overnight order.",
        status: "blocked",
        latency_ms: res.latency_ms,
        timestamp: formatTimeNow(),
      });
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const handleDispatchOvernightOrders = async (): Promise<boolean> => {
    if (isBusy) return false;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "dispatchOvernightOrders",
      title: "Dispatching Overnight Morning Orders",
      summary:
        "Deducting baked goods from Inventory and posting credit entries to Retailers & Khata...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        dispatchedCount: number;
        totalPieces: number;
        totalAmountInr: number;
      }>("dispatchOvernightOrders");

      if (res.ok && res.result) {
        const { dispatchedCount, totalPieces, totalAmountInr } = res.result;
        upsertFeedItem({
          id: feedId,
          tool: "dispatchOvernightOrders",
          title: `Morning Dispatch Committed (${dispatchedCount} ${
            dispatchedCount === 1 ? "order" : "orders"
          })`,
          summary: `Deducted ${totalPieces} pcs from Baked Products and posted ₹${totalAmountInr.toLocaleString(
            "en-IN"
          )} to Retailers & Khata.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            pieces: `${totalPieces} pcs`,
            amount: `₹${totalAmountInr.toLocaleString("en-IN")}`,
          },
        });
        setActiveTab("khata");
        return true;
      }

      upsertFeedItem({
        id: feedId,
        tool: "dispatchOvernightOrders",
        title: "Morning Dispatch Blocked",
        summary: res.error ?? "Unable to dispatch overnight orders.",
        status: "blocked",
        latency_ms: res.latency_ms,
        timestamp: formatTimeNow(),
      });
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenScanner = (defaultType?: ScannedBillDocType) => {
    setScannerDefaultType(defaultType ?? "supplier_challan");
    setScannerOpen(true);
  };

  const handleOpenWhatsAppNudge = (retailer: Retailer) => {
    const latestSale = [...(db?.khata_entries ?? [])]
      .filter(
        (e) =>
          e.status === "committed" &&
          e.category === "retailer_credit_sale" &&
          e.party_name.toLowerCase() === retailer.name.toLowerCase()
      )
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )[0];

    const countdown = computeCreditCountdown({
      balanceInr: retailer.current_balance_inr,
      creditPeriodDays: retailer.creditPeriodDays ?? retailer.credit_cycle_days,
      creditStartDate: retailer.creditStartDate,
      fallbackStartDate: retailer.oldest_unpaid_date,
      partyType: "retailer",
    });

    setNudgeTarget({
      buyerId: retailer.buyer_id,
      retailerName: retailer.name,
      balanceInr: retailer.current_balance_inr,
      phone: retailer.phone ?? "",
      recentItemsSummary: latestSale?.description ?? "",
      language: retailer.preferredLanguage ?? "kn",
      creditPeriodDays: countdown.creditPeriodDays,
      daysElapsed: countdown.daysElapsed,
      daysRemaining: countdown.daysRemaining,
      bakeryUpiId: db?.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID,
      openedAt: Date.now(),
    });
  };

  const handleSaveRetailerContact = async (payload: {
    buyerId: string;
    partyName: string;
    phone: string;
    preferredLanguage: NudgeLanguage;
  }): Promise<boolean> => {
    const res = await callTool("updateRetailerContact", payload);
    return Boolean(res.ok);
  };

  const handleSaveBakeryUpiId = async (upiId: string): Promise<boolean> => {
    const res = await callTool("updateBakeryUpiId", { bakeryUpiId: upiId });
    return Boolean(res.ok);
  };

  const handleLogSupplierPayment = async (supplier: Supplier) => {
    if (isBusy || supplier.pending_payable_inr <= 0) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();
    const amount = supplier.pending_payable_inr;

    upsertFeedItem({
      id: feedId,
      tool: "log_stock_or_payment",
      title: `Recording Supplier Payment · ${supplier.name}`,
      summary: `Paying ₹${amount.toLocaleString("en-IN")} via UPI & clearing 15-day payable...`,
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        party_name: string;
        amount_inr: number;
        remaining_payable_inr: number;
        entry: { txn_id: string };
      }>("log_stock_or_payment", {
        action_type: "supplier_payment",
        party_name: supplier.name,
        item_or_mode: "UPI",
        qty_or_amount: amount,
      });

      if (res.ok && res.result) {
        upsertFeedItem({
          id: feedId,
          tool: "log_stock_or_payment",
          title: `Supplier Paid · ${res.result.party_name}`,
          summary: `Paid ₹${res.result.amount_inr.toLocaleString(
            "en-IN"
          )} via UPI. Remaining payable: ₹${res.result.remaining_payable_inr.toLocaleString(
            "en-IN"
          )}.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            txn: res.result.entry.txn_id,
            to_pay: `₹${res.result.remaining_payable_inr.toLocaleString(
              "en-IN"
            )}`,
          },
        });
      } else {
        upsertFeedItem({
          id: feedId,
          tool: "log_stock_or_payment",
          title: "Supplier Payment Failed",
          summary: res.error ?? "Unable to log supplier payment.",
          status: "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const closeAllTourModals = () => {
    setMorningBriefingOpen(false);
    setScannerOpen(false);
    setNudgeTarget(null);
    setDailyPulseOpen(false);
    setExportModalOpen(false);
    setLogBatchOpen(false);
    setDayEndCloseoutOpen(false);
    setChallanTarget(null);
  };

  const handleTryDemoStep = (step: GuidedDemoStep) => {
    closeAllTourModals();
    switch (step.id) {
      case "voice_lookup": {
        setActiveTab("inventory");
        setInventorySubTab("raw");
        if (connectionState === "idle" || connectionState === "error") {
          void handleMicClick();
        }
        break;
      }
      case "overnight_briefing": {
        setMorningBriefingOpen(true);
        break;
      }
      case "bill_scanner": {
        setScannerDefaultType("supplier_challan");
        setScannerOpen(true);
        break;
      }
      case "whatsapp_nudge": {
        setActiveTab("retailers");
        const ramesh =
          db?.retailers.find((r) =>
            r.name.toLowerCase().includes("ramesh")
          ) ??
          db?.retailers.find((r) => r.current_balance_inr > 0) ??
          db?.retailers[0];
        if (ramesh) {
          handleOpenWhatsAppNudge(ramesh);
        }
        break;
      }
      case "daily_pulse": {
        setActiveTab("khata");
        setDailyPulseOpen(true);
        break;
      }
      case "gst_export": {
        setActiveTab("khata");
        setExportModalOpen(true);
        break;
      }
    }
  };

  const handleRunSamplePrompt = async (prompt: DemoSamplePrompt) => {
    const isLive =
      connectionState === "listening" || connectionState === "speaking";
    if (isLive) {
      const sent = voiceClientRef.current?.sendTextPrompt(prompt.text);
      if (sent) return;
    }
    if (isBusy) return;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();
    upsertFeedItem({
      id: feedId,
      tool: prompt.fallbackTool,
      title: `Demo Prompt · ${prompt.languageLabel}`,
      summary: `Running "${prompt.text}" against live Cloud Firestore...`,
      status: "running",
      timestamp: formatTimeNow(),
    });
    try {
      const res = await callTool<Record<string, unknown>>(
        prompt.fallbackTool,
        prompt.fallbackArgs
      );
      if (res.ok && res.result) {
        if (prompt.fallbackTool === "checkItemStock") {
          const items = Array.isArray(res.result.items)
            ? (res.result.items as Array<Record<string, unknown>>)
            : [];
          const summary =
            items.length > 0
              ? items
                  .map((i) => {
                    const sellable = Number(
                      i.sellableQuantity ?? i.qty_in_stock ?? 0
                    );
                    const expired = Number(i.expiredQuantity ?? 0);
                    const unit = String(i.unit ?? "");
                    return expired > 0
                      ? `${String(i.name ?? "")}: ${sellable} sellable ${unit} (${expired} expired awaiting closeout)`
                      : `${String(i.name ?? "")}: ${sellable} ${unit}`;
                  })
                  .join(" · ")
              : "No matching inventory items.";
          setActiveTab("inventory");
          setInventorySubTab("raw");
          upsertFeedItem({
            id: feedId,
            tool: prompt.fallbackTool,
            title: `Live Stock Check · "${prompt.text}"`,
            summary,
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
          });
        } else {
          const parties = Array.isArray(res.result.parties)
            ? (res.result.parties as Array<Record<string, unknown>>)
            : [];
          const summary =
            parties.length > 0
              ? parties
                  .map(
                    (p) =>
                      `${String(p.name ?? "")}: ₹${Number(
                        p.pending_balance_inr ?? 0
                      ).toLocaleString("en-IN")} (To Collect)`
                  )
                  .join(" · ")
              : "Party not found.";
          setActiveTab("retailers");
          upsertFeedItem({
            id: feedId,
            tool: prompt.fallbackTool,
            title: `Live Party Balance · "${prompt.text}"`,
            summary,
            status: "committed",
            latency_ms: res.latency_ms,
            timestamp: formatTimeNow(),
          });
        }
      } else {
        upsertFeedItem({
          id: feedId,
          tool: prompt.fallbackTool,
          title: "Sample Prompt Failed",
          summary: res.error ?? "Unable to query Cloud Firestore.",
          status: "blocked",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleCommitScannedBill = async (
    payload: BillCommitPayload
  ): Promise<boolean> => {
    if (isBusy) return false;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "commitScannedBill",
      title: `Posting Scanned Bill · ${payload.partyOrBillerName}`,
      summary: `Writing ₹${payload.totalAmountInr.toLocaleString(
        "en-IN"
      )} to Cloud Firestore...`,
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        documentType: ScannedBillDocType;
        partyOrBillerName: string;
        totalAmountInr: number;
        restockedCount?: number;
        createdRawCount?: number;
      }>("commitScannedBill", { ...payload });

      if (res.ok && res.result) {
        const {
          documentType,
          partyOrBillerName,
          totalAmountInr,
          restockedCount,
          createdRawCount,
        } = res.result;

        let summary = `Posted ₹${totalAmountInr.toLocaleString(
          "en-IN"
        )} to Khata.`;
        if (documentType === "supplier_challan") {
          summary = `Restocked ${restockedCount ?? 0} raw material${
            (restockedCount ?? 0) === 1 ? "" : "s"
          }${
            createdRawCount ? ` (${createdRawCount} new)` : ""
          }, updated ${partyOrBillerName} payable, and logged ₹${totalAmountInr.toLocaleString(
            "en-IN"
          )} in Khata.`;
          setActiveTab("inventory");
          setInventorySubTab("raw");
        } else if (documentType === "utility_bill") {
          summary = `${
            payload.markAsPaid ? "Paid & logged" : "Saved due"
          } utility bill for ${partyOrBillerName} (₹${totalAmountInr.toLocaleString(
            "en-IN"
          )}).`;
          setActiveTab("bills");
        } else {
          summary = `Recorded outgoing Khata expense for ${partyOrBillerName} (₹${totalAmountInr.toLocaleString(
            "en-IN"
          )} via ${payload.paymentMode}).`;
          setActiveTab("khata");
        }

        upsertFeedItem({
          id: feedId,
          tool: "commitScannedBill",
          title: `Scanned Bill Posted · ${partyOrBillerName}`,
          summary,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            type: documentType,
            amount: `₹${totalAmountInr.toLocaleString("en-IN")}`,
          },
        });
        return true;
      }

      upsertFeedItem({
        id: feedId,
        tool: "commitScannedBill",
        title: "Scanned Bill Post Failed",
        summary: res.error ?? "Unable to commit scanned bill.",
        status: "blocked",
        latency_ms: res.latency_ms,
        timestamp: formatTimeNow(),
      });
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const handleLogProductionBatch = async (input: {
    itemName: string;
    quantityProduced: number;
    notes?: string;
  }): Promise<boolean> => {
    if (isBusy) return false;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "logProductionBatch",
      title: `Logging Batch · +${input.quantityProduced} ${input.itemName}`,
      summary: "Adding finished stock and deducting recipe BOM raw materials...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        itemName: string;
        quantityProduced: number;
        unit: string;
        newBakedQtyInStock: number;
        deductedIngredients: Array<{
          matchedRawItemName: string | null;
          ingredientName: string;
          deductedStockQty: number;
          stockUnit: string | null;
        }>;
        totalEstimatedCostInr: number;
        warnings: string[];
      }>("logProductionBatch", { ...input });

      if (res.ok && res.result) {
        const {
          itemName,
          quantityProduced,
          unit,
          newBakedQtyInStock,
          deductedIngredients,
          totalEstimatedCostInr,
        } = res.result;
        const deductedSummary = deductedIngredients
          .map(
            (d) =>
              `${d.deductedStockQty} ${d.stockUnit ?? ""} ${
                d.matchedRawItemName ?? d.ingredientName
              }`
          )
          .join(", ");

        setActiveTab("inventory");
        setInventorySubTab("baked");
        upsertFeedItem({
          id: feedId,
          tool: "logProductionBatch",
          title: `Production Batch Logged · +${quantityProduced} ${unit} ${itemName}`,
          summary: `Total ${itemName} stock: ${newBakedQtyInStock} ${unit}.${
            deductedSummary ? ` Deducted: ${deductedSummary}.` : ""
          }`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: {
            estCost: `₹${Math.round(totalEstimatedCostInr).toLocaleString("en-IN")}`,
          },
        });
        return true;
      }

      upsertFeedItem({
        id: feedId,
        tool: "logProductionBatch",
        title: "Production Batch Failed",
        summary: res.error ?? "Unable to log production batch.",
        status: "blocked",
        latency_ms: res.latency_ms,
        timestamp: formatTimeNow(),
      });
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecordDayEndCloseout = async (input: {
    itemName: string;
    quantity: number;
    disposition: WastageDisposition;
    discountedUnitPrice?: number;
    notes?: string;
  }): Promise<boolean> => {
    if (isBusy) return false;
    setIsBusy(true);
    setTurnCount((c) => c + 1);
    const feedId = makeFeedId();

    upsertFeedItem({
      id: feedId,
      tool: "recordDayEndCloseout",
      title: `Recording Day-End Closeout · ${input.itemName}`,
      summary: "Updating Baked Products stock, Daily Pulse & Stock Movements...",
      status: "running",
      timestamp: formatTimeNow(),
    });

    try {
      const res = await callTool<{
        wastageEntry: WastageEntry;
        newQtyInStock: number;
      }>("recordDayEndCloseout", { ...input });

      if (res.ok && res.result?.wastageEntry) {
        const entry = res.result.wastageEntry;
        const newQty = res.result.newQtyInStock;
        const isWastage = entry.disposition === "wastage_spoiled";

        setActiveTab("inventory");
        setInventorySubTab("baked");
        upsertFeedItem({
          id: feedId,
          tool: "recordDayEndCloseout",
          title: isWastage
            ? `Day-End Wastage · -${entry.quantity} ${entry.unit} ${entry.itemName}`
            : `Clearance Sale · +₹${entry.recoveredAmountInr.toLocaleString("en-IN")} (${entry.itemName})`,
          summary: isWastage
            ? `Logged ₹${entry.estimatedCostLossInr.toLocaleString(
                "en-IN"
              )} spoilage loss. Remaining: ${newQty} ${entry.unit}.`
            : `Sold ${entry.quantity} ${entry.unit} at discount; recovered +₹${entry.recoveredAmountInr.toLocaleString(
                "en-IN"
              )} into Khata. Remaining: ${newQty} ${entry.unit}.`,
          status: "committed",
          latency_ms: res.latency_ms,
          timestamp: formatTimeNow(),
          meta: isWastage
            ? { loss: `-₹${entry.estimatedCostLossInr.toLocaleString("en-IN")}` }
            : { recovered: `+₹${entry.recoveredAmountInr.toLocaleString("en-IN")}` },
        });
        return true;
      }

      upsertFeedItem({
        id: feedId,
        tool: "recordDayEndCloseout",
        title: "Day-End Closeout Failed",
        summary: res.error ?? "Unable to record day-end closeout.",
        status: "blocked",
        latency_ms: res.latency_ms,
        timestamp: formatTimeNow(),
      });
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenChallanForRetailer = (retailer: Retailer) => {
    if (!db) return;
    const now = syncedNowMs || Date.now();
    const extracted = extractChallanItemsForParty(db, retailer.name);
    const validation = validateDeliveryChallanItems(
      extracted.items,
      db.baked_products,
      {
        nowMs: now,
        strictStockCheck: extracted.source !== "committed_sale",
      }
    );
    if (!validation.valid && validation.blockingReason) {
      upsertFeedItem({
        id: makeFeedId(),
        tool: "generateDeliveryChallan",
        title: `Challan Blocked · ${retailer.name}`,
        summary: validation.blockingReason,
        status: "blocked",
        timestamp: formatTimeNow(),
      });
    }
    setChallanTarget({
      partyName: retailer.name,
      phone: retailer.phone ?? "",
      dateIst: extracted.dateIst,
      paymentStatus: extracted.paymentStatus,
      items: extracted.items,
      fromCommittedSale: extracted.source === "committed_sale",
      openedAt: Date.now(),
    });
  };

  const handleOpenChallanForKhataEntry = (entry: KhataEntry) => {
    if (!db) return;
    const now = syncedNowMs || Date.now();
    const matchedRetailer = db.retailers.find(
      (r) => r.name.toLowerCase() === entry.party_name.toLowerCase()
    );
    const items = parseKhataEntryToChallanItems(entry, db.baked_products);
    const validation = validateDeliveryChallanItems(items, db.baked_products, {
      nowMs: now,
      strictStockCheck: false,
    });
    if (!validation.valid && validation.blockingReason) {
      upsertFeedItem({
        id: makeFeedId(),
        tool: "generateDeliveryChallan",
        title: `Challan Blocked · ${matchedRetailer?.name ?? entry.party_name}`,
        summary: validation.blockingReason,
        status: "blocked",
        timestamp: formatTimeNow(),
      });
    }
    setChallanTarget({
      partyName: matchedRetailer?.name ?? entry.party_name,
      phone: matchedRetailer?.phone ?? "",
      dateIst: getIstDateKey(entry.created_at),
      paymentStatus:
        entry.payment_mode === "Credit" &&
        (!matchedRetailer || matchedRetailer.current_balance_inr > 0)
          ? "15-Day Credit"
          : "Paid",
      items,
      notes: entry.description,
      fromCommittedSale: true,
      openedAt: Date.now(),
    });
  };

  const handleOpenChallanForOrder = (order: OvernightOrder) => {
    const now = syncedNowMs || Date.now();
    const matchedRetailer = db?.retailers.find(
      (r) => r.name.toLowerCase() === order.retailerName.toLowerCase()
    );
    const items = parseOvernightOrderToChallanItems(order);
    const validation = validateDeliveryChallanItems(
      items,
      db?.baked_products ?? [],
      { nowMs: now, strictStockCheck: order.status === "pending_morning" }
    );
    if (!validation.valid && validation.blockingReason) {
      upsertFeedItem({
        id: makeFeedId(),
        tool: "generateDeliveryChallan",
        title: `Challan Blocked · ${matchedRetailer?.name ?? order.retailerName}`,
        summary: validation.blockingReason,
        status: "blocked",
        timestamp: formatTimeNow(),
      });
      return;
    }
    setChallanTarget({
      partyName: matchedRetailer?.name ?? order.retailerName,
      phone: matchedRetailer?.phone ?? "",
      dateIst: getIstDateKey(order.createdAt),
      paymentStatus:
        order.status === "pending_morning"
          ? "Pending Collection"
          : "15-Day Credit",
      items,
      notes: `Overnight ${order.source} order (${order.language})`,
      fromCommittedSale: order.status !== "pending_morning",
      openedAt: Date.now(),
    });
  };

  const pendingApprovalCount =
    db?.approval_queue.filter((r) => r.status === "pending").length ?? 0;

  const canUndo =
    (db?.undo_stack?.length ?? 0) > 0 ||
    (db?.khata_entries.some((e) => e.status === "committed") ?? false);

  return (
    <div className="min-h-screen bg-[#F8F9FA] pb-24 sm:pb-20 overflow-x-hidden">
      <TopHeader
        role={role}
        onRoleChange={setRole}
        onResetDemo={handleResetDemo}
        onOpenScanner={() => handleOpenScanner("supplier_challan")}
        onOpenDailyPulse={() => setDailyPulseOpen(true)}
        onOpenExport={() => setExportModalOpen(true)}
        onToggleDemoTour={() => {
          setTourActive((prev) => {
            if (prev) {
              closeAllTourModals();
              return false;
            }
            setTourStepIndex(0);
            return true;
          });
        }}
        demoTourActive={tourActive}
        isResetting={isResetting}
        pendingApprovalCount={pendingApprovalCount}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        <OvernightOrdersBar
          db={db}
          nowMs={syncedNowMs}
          role={role}
          isBusy={isBusy}
          briefingOpen={morningBriefingOpen}
          onBriefingOpenChange={setMorningBriefingOpen}
          highlightBar={
            tourActive &&
            GUIDED_DEMO_STEPS[tourStepIndex]?.id === "overnight_briefing"
          }
          onCaptureOvernightOrder={handleCaptureOvernightOrder}
          onDispatchOvernightOrders={handleDispatchOvernightOrders}
          onOpenChallanForOrder={handleOpenChallanForOrder}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Left Column: Voice Console Card */}
          <div className="lg:col-span-4">
            <VoiceConsoleCard
              role={role}
              connectionState={connectionState}
              connectionError={connectionError}
              micLevel={micLevel}
              pttHeld={pttHeld}
              onMicClick={() => void handleMicClick()}
              onPttStart={() => {
                setPttHeld(true);
                voiceClientRef.current?.setPushToTalkActive(true);
              }}
              onPttEnd={() => {
                setPttHeld(false);
                voiceClientRef.current?.setPushToTalkActive(false);
              }}
              onDisconnect={() => void voiceClientRef.current?.disconnect()}
              rnnoiseActive={rnnoiseActive}
              onToggleRnnoise={handleToggleRnnoise}
              micMode={micMode}
              onToggleMicMode={handleToggleMicMode}
              activePromptCard={activePromptCard}
              onSelectPromptCard={setActivePromptCard}
              bargeInActive={bargeInActive}
              onTriggerBargeIn={handleTriggerBargeIn}
              isBusy={isBusy}
              highlightMic={
                tourActive &&
                GUIDED_DEMO_STEPS[tourStepIndex]?.id === "voice_lookup"
              }
              onRunDemoCommand={handleRunDemoCommand}
            />
          </div>

          {/* Center Column: Live Agent Action Feed */}
          <div className="lg:col-span-4">
            <ActionFeedColumn
              feed={feed}
              pendingReadback={pendingReadback}
              onConfirmReadback={handleConfirmReadback}
              onCancelReadback={handleCancelReadback}
              onUndoLastAction={handleUndoLastAction}
              isBusy={isBusy}
              canUndo={canUndo}
            />
          </div>

          {/* Right Column: Owner Exceptions & 5-Tab Live Registers */}
          <div className="lg:col-span-4">
            <RegistersColumn
              db={db}
              nowMs={syncedNowMs}
              storageBackend={storageBackend}
              role={role}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              inventorySubTab={inventorySubTab}
              onInventorySubTabChange={setInventorySubTab}
              onResolveApproval={handleResolveApproval}
              onPayBill={handlePayBill}
              onLogSupplierPayment={(sup) => void handleLogSupplierPayment(sup)}
              onOpenScanner={handleOpenScanner}
              onOpenWhatsAppNudge={handleOpenWhatsAppNudge}
              onOpenDailyPulse={() => setDailyPulseOpen(true)}
              onOpenExport={() => setExportModalOpen(true)}
              onOpenLogBatch={() => setLogBatchOpen(true)}
              onOpenDayEndCloseout={() => {
                setSyncedNowMs(Date.now());
                setDayEndCloseoutOpen(true);
              }}
              onOpenChallanForRetailer={handleOpenChallanForRetailer}
              onOpenChallanForKhataEntry={handleOpenChallanForKhataEntry}
              isBusy={isBusy}
            />
          </div>
        </div>
      </main>

      {scannerOpen && (
        <BillScannerModal
          key={scannerDefaultType}
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          db={db}
          role={role}
          isBusy={isBusy}
          defaultDocType={scannerDefaultType}
          onApproveAndPost={handleCommitScannedBill}
        />
      )}

      {nudgeTarget && (
        <WhatsAppNudgeModal
          key={`${nudgeTarget.buyerId}_${nudgeTarget.language}_${nudgeTarget.openedAt}`}
          target={nudgeTarget}
          isBusy={isBusy}
          onClose={() => setNudgeTarget(null)}
          onSaveContact={handleSaveRetailerContact}
          onSaveBakeryUpiId={handleSaveBakeryUpiId}
        />
      )}

      {dailyPulseOpen && (
        <DailyPulseModal
          db={db}
          liveConnected={
            connectionState === "listening" || connectionState === "speaking"
          }
          onClose={() => setDailyPulseOpen(false)}
          onSpeakWithGeminiLive={(spokenSummaryEn) =>
            voiceClientRef.current?.sendTextPrompt(
              `Please summarize and read aloud today's Daily Profit & Cashflow Pulse cleanly based on these live numbers: ${spokenSummaryEn}`
            ) ?? false
          }
        />
      )}

      {exportModalOpen && (
        <ExportAccountantModal
          db={db}
          onClose={() => setExportModalOpen(false)}
        />
      )}

      {logBatchOpen && (
        <LogBatchModal
          db={db}
          isBusy={isBusy}
          onClose={() => setLogBatchOpen(false)}
          onConfirmBatch={handleLogProductionBatch}
        />
      )}

      {dayEndCloseoutOpen && (
        <DayEndCloseoutModal
          db={db}
          nowMs={syncedNowMs}
          isBusy={isBusy}
          onClose={() => setDayEndCloseoutOpen(false)}
          onConfirmCloseout={handleRecordDayEndCloseout}
        />
      )}

      {challanTarget && (
        <DeliveryChallanModal
          key={`${challanTarget.partyName}_${challanTarget.openedAt}`}
          target={challanTarget}
          db={db}
          nowMs={syncedNowMs}
          onClose={() => setChallanTarget(null)}
        />
      )}

      {tourActive && (
        <GuidedDemoOverlay
          currentStepIndex={tourStepIndex}
          liveConnected={
            connectionState === "listening" || connectionState === "speaking"
          }
          isBusy={isBusy}
          isResetting={isResetting}
          onSelectStep={(idx) => {
            closeAllTourModals();
            setTourStepIndex(idx);
          }}
          onTryCurrentStep={handleTryDemoStep}
          onRunSamplePrompt={(prompt) => void handleRunSamplePrompt(prompt)}
          onResetDemo={() => void handleResetDemo()}
          onExitTour={() => {
            closeAllTourModals();
            setTourActive(false);
          }}
        />
      )}

      <BottomTelemetryBar
        latencyMs={latencyMs}
        activeModel={activeModel}
        turnCostInr={turnCostInr}
        turnCount={turnCount}
      />
    </div>
  );
}
