"use client";

import { useState } from "react";
import {
  AlertOctagon,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Package,
  Truck,
  Store,
  BookOpen,
  Receipt,
  Phone,
  AlertTriangle,
  CheckCircle2,
  Flame,
  FileText,
  ArrowDownLeft,
  ArrowUpRight,
  Tag,
  ScanLine,
  MessageCircle,
  Activity,
  FileSpreadsheet,
  BellRing,
  ChefHat,
  Clock,
  IndianRupee,
  Moon,
} from "lucide-react";
import {
  computeDailyProfitAndCashflowPulse,
  getIstDateKey,
} from "@/lib/dailyPulse";
import { computeAllCreditReminders } from "@/lib/creditReminders";
import { computeBakedProductStock } from "@/lib/bakeryRecipes";
import type {
  ApprovalRequest,
  BakeryDatabase,
  InventorySubTab,
  KhataEntry,
  KhataFilter,
  RegisterTab,
  Retailer,
  ScannedBillDocType,
  StorageBackend,
  Supplier,
  UserRole,
} from "@/types/bakery";

interface RegistersColumnProps {
  db: BakeryDatabase | null;
  nowMs: number;
  storageBackend: StorageBackend | null;
  role: UserRole;
  activeTab: RegisterTab;
  onTabChange: (tab: RegisterTab) => void;
  inventorySubTab: InventorySubTab;
  onInventorySubTabChange: (sub: InventorySubTab) => void;
  onResolveApproval: (
    request: ApprovalRequest,
    decision: "approved" | "rejected"
  ) => void;
  onPayBill: (billName: string) => void;
  onLogSupplierPayment: (supplier: Supplier) => void;
  onOpenScanner: (defaultDocType?: ScannedBillDocType) => void;
  onOpenWhatsAppNudge: (retailer: Retailer) => void;
  onOpenDailyPulse: () => void;
  onOpenExport: () => void;
  onOpenLogBatch: () => void;
  onOpenDayEndCloseout: () => void;
  onOpenChallanForRetailer: (retailer: Retailer) => void;
  onOpenChallanForKhataEntry: (entry: KhataEntry) => void;
  isBusy: boolean;
}

function isCashFlowEntry(entry: KhataEntry): boolean {
  return entry.category !== "retailer_credit_sale";
}

export function RegistersColumn({
  db,
  nowMs,
  storageBackend,
  role,
  activeTab,
  onTabChange,
  inventorySubTab,
  onInventorySubTabChange,
  onResolveApproval,
  onPayBill,
  onLogSupplierPayment,
  onOpenScanner,
  onOpenWhatsAppNudge,
  onOpenDailyPulse,
  onOpenExport,
  onOpenLogBatch,
  onOpenDayEndCloseout,
  onOpenChallanForRetailer,
  onOpenChallanForKhataEntry,
  isBusy,
}: RegistersColumnProps) {
  const [khataFilter, setKhataFilter] = useState<KhataFilter>("all");
  const [movementsOpen, setMovementsOpen] = useState(true);
  const [movementScope, setMovementScope] = useState<"today" | "all">("today");

  const todayIst = db ? getIstDateKey(new Date()) : "";
  const allStockMovements = db?.stock_movements ?? [];
  const todayStockMovements = todayIst
    ? allStockMovements.filter(
        (m) => (m.dateIst || getIstDateKey(m.timestamp)) === todayIst
      )
    : [];
  const displayedMovements =
    movementScope === "today" ? todayStockMovements : allStockMovements;

  const pendingApprovals =
    db?.approval_queue.filter((req) => req.status === "pending") ?? [];

  const creditReminders = db ? computeAllCreditReminders(db) : null;
  const supplierAlerts = creditReminders?.supplierPaymentReminders ?? [];
  const retailerNudges = creditReminders?.retailersDueForNudge ?? [];
  const hasOverdueRetailer = retailerNudges.some(
    (r) => r.status === "overdue" || r.status === "due_today"
  );
  const hasUrgentSupplier = supplierAlerts.some(
    (s) => s.tier === "overdue" || s.tier === "due_today" || s.tier === "due_3d"
  );

  const tabs: {
    id: RegisterTab;
    label: string;
    icon: typeof Package;
    redBadge?: number;
    badgeTone?: "red" | "amber";
  }[] = [
    { id: "inventory", label: "Inventory", icon: Package },
    {
      id: "suppliers",
      label: "Suppliers",
      icon: Truck,
      redBadge: supplierAlerts.length > 0 ? supplierAlerts.length : undefined,
      badgeTone: hasUrgentSupplier ? "red" : "amber",
    },
    {
      id: "retailers",
      label: "Retailers",
      icon: Store,
      redBadge: retailerNudges.length > 0 ? retailerNudges.length : undefined,
      badgeTone: hasOverdueRetailer ? "red" : "amber",
    },
    { id: "khata", label: "Khata", icon: BookOpen },
    { id: "bills", label: "Bills", icon: Receipt },
  ];

  // Khata Cashflow Calculations (committed cash entries only; credit sales are non-cash)
  const committedEntries =
    db?.khata_entries.filter((e) => e.status === "committed") ?? [];
  const moneyIn = committedEntries
    .filter((e) => isCashFlowEntry(e) && e.direction === "in")
    .reduce((sum, e) => sum + e.amount_inr, 0);
  const moneyOut = committedEntries
    .filter((e) => isCashFlowEntry(e) && e.direction === "out")
    .reduce((sum, e) => sum + e.amount_inr, 0);
  const netCashflow = moneyIn - moneyOut;

  const filteredKhata = [...(db?.khata_entries ?? [])]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .filter((entry) => {
      if (khataFilter === "retailers_in") {
        return entry.category === "retailer_payment";
      }
      if (khataFilter === "counter_sales") {
        return entry.category === "counter_collection";
      }
      if (khataFilter === "suppliers_out") {
        return entry.category === "supplier_payment";
      }
      return true;
    });

  return (
    <section className="flex flex-col gap-4 min-w-0">
      {/* Pinned Soft-Red Owner Approval Queue Card */}
      {pendingApprovals.length > 0 && (
        <div className="rounded-2xl border border-[#FAD2CF] bg-[#FCE8E6]/75 p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D93025] text-white">
                <AlertOctagon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#D93025]">
                  Owner Approval Queue
                </h2>
                <p className="text-sm text-[#A50E0E]">
                  {pendingApprovals.length} blocked dispatch{" "}
                  {pendingApprovals.length === 1 ? "request" : "requests"}{" "}
                  awaiting owner decision
                </p>
              </div>
            </div>
            {role === "Dispatch Staff" && (
              <span className="rounded-full bg-[#FFFFFF] px-3 py-1 text-sm font-medium text-[#D93025] ring-1 ring-[#FAD2CF]">
                Owner Sign-Off
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-2.5">
            {pendingApprovals.map((req) => (
              <div
                key={req.request_id}
                className="rounded-xl border border-[#FAD2CF] bg-[#FFFFFF] p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#202124]">
                      {req.buyer_name} · {req.qty} {req.item_name}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#D93025] break-words">
                      {req.reason}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold text-[#202124]">
                    ₹{req.amount_inr.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onResolveApproval(req, "rejected")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D93025] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#D93025] transition-colors hover:bg-[#FCE8E6] disabled:opacity-50 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onResolveApproval(req, "approved")}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#187734] disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Bakery Registers Card with Responsive Zero-Scrollbar Tab Bar */}
      <div className="rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-2xs overflow-hidden">
        <div className="border-b border-[#E8EAED] px-3 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
            <h2 className="text-base font-semibold text-[#202124]">
              Live Bakery Registers
            </h2>
            {storageBackend === "firestore" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EA] px-3 py-1 text-sm font-medium text-[#1E8E3E] ring-1 ring-[#CEEAD6]">
                <span className="h-2 w-2 rounded-full bg-[#1E8E3E]" />
                Cloud Firestore • Live
              </span>
            ) : storageBackend === "local_json" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F3F4] px-3 py-1 text-sm font-medium text-[#5F6368] ring-1 ring-[#E8EAED]">
                <span className="h-2 w-2 rounded-full bg-[#5F6368]" />
                Local JSON Fallback
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-[#F1F3F4] px-3 py-1 text-sm font-medium text-[#5F6368]">
                Connecting...
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-3 sm:grid-cols-5 overflow-x-hidden"
            role="tablist"
            aria-label="Live Bakery Registers Tabs"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex min-h-11 flex-col items-center justify-center gap-1 px-1.5 py-2 text-center transition-colors cursor-pointer ${
                    isActive
                      ? "text-[#1A73E8]"
                      : "text-[#5F6368] hover:text-[#202124]"
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon className="h-4.5 w-4.5" />
                    {tab.redBadge !== undefined && (
                      <span
                        className={`absolute -right-3 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs font-bold leading-none text-white ${
                          tab.badgeTone === "amber"
                            ? "bg-[#E37400]"
                            : "bg-[#D93025]"
                        }`}
                      >
                        {tab.redBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-medium leading-tight">
                    {tab.label}
                  </span>
                  {isActive && (
                    <span className="absolute inset-x-1.5 bottom-0 h-[2.5px] rounded-t-full bg-[#1A73E8]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-4">
          {!db ? (
            <div className="py-10 text-center text-sm text-[#5F6368]">
              Loading live bakery registers...
            </div>
          ) : activeTab === "inventory" ? (
            <div className="flex flex-col gap-3">
              {/* Compact Inventory Action Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#5F6368]">
                  Live stock, BOM &amp; expiry
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenLogBatch}
                    disabled={isBusy}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#1A73E8] px-3.5 py-1.5 text-sm font-semibold text-white shadow-2xs hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
                  >
                    <ChefHat className="h-3.5 w-3.5" />
                    Log Bake / Batch
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDayEndCloseout}
                    disabled={isBusy}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#FAD29C] bg-[#FEF7E0] px-3.5 py-1.5 text-sm font-semibold text-[#B06000] hover:bg-[#FAD29C]/40 disabled:opacity-50 cursor-pointer"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Day-End Closeout
                  </button>
                </div>
              </div>

              {/* Prominent Two-Pill Segmented Toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-full border border-[#E8EAED] bg-[#F8F9FA] p-1">
                <button
                  type="button"
                  onClick={() => onInventorySubTabChange("raw")}
                  className={`min-h-10 rounded-full px-2 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                    inventorySubTab === "raw"
                      ? "bg-[#FFFFFF] text-[#1A73E8] shadow-2xs ring-1 ring-[#D2E3FC]"
                      : "text-[#5F6368] hover:text-[#202124]"
                  }`}
                >
                  Raw Materials ({db.raw_materials.length})
                </button>
                <button
                  type="button"
                  onClick={() => onInventorySubTabChange("baked")}
                  className={`min-h-10 rounded-full px-2 py-1.5 text-sm font-semibold transition-all cursor-pointer ${
                    inventorySubTab === "baked"
                      ? "bg-[#FFFFFF] text-[#1A73E8] shadow-2xs ring-1 ring-[#D2E3FC]"
                      : "text-[#5F6368] hover:text-[#202124]"
                  }`}
                >
                  Baked Products ({db.baked_products.length})
                </button>
              </div>

              {inventorySubTab === "raw" ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                    <span className="text-sm font-medium text-[#5F6368]">
                      Raw stock &amp; supplier deliveries
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenScanner("supplier_challan")}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-medium text-[#1A73E8] hover:bg-[#D2E3FC]/70 cursor-pointer"
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      Scan Challan
                    </button>
                  </div>
                  {db.raw_materials.map((item) => {
                    const needsReorder =
                      item.qty_in_stock <= item.low_stock_threshold;
                    return (
                      <div
                        key={item.item_id}
                        className={`flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 rounded-xl border p-3 ${
                          needsReorder
                            ? "border-[#FAD29C] bg-[#FEF7E0]/60"
                            : "border-[#E8EAED] bg-[#F8F9FA]/60"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#202124]">
                            {item.name}
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-[#202124]">
                            Buy ₹{item.purchase_cost_inr.toLocaleString("en-IN")}{" "}
                            / {item.unit}
                          </div>
                          <div className="mt-0.5 text-sm text-[#5F6368]">
                            Supplier: {item.preferred_supplier} · Min{" "}
                            {item.low_stock_threshold} {item.unit}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-mono text-sm font-semibold text-[#202124]">
                            {item.qty_in_stock} {item.unit}
                          </span>
                          {needsReorder ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-sm font-semibold text-[#D93025] ring-1 ring-[#FAD2CF]">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Reorder Needed
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-medium text-[#1E8E3E]">
                              Stock Healthy
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {db.baked_products.map((item) => {
                    const stock = computeBakedProductStock(item, nowMs);
                    const freshness = stock.freshness;
                    const bakeTrigger =
                      stock.sellableQuantity <= item.batch_trigger_threshold;
                    return (
                      <div
                        key={item.item_id}
                        className={`flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 rounded-xl border p-3 ${
                          stock.isFullyExpired
                            ? "border-[#FAD2CF] bg-[#FCE8E6]/45"
                            : freshness.isExpiringSoon || stock.hasExpiredStock
                            ? "border-[#FAD29C] bg-[#FEF7E0]/55"
                            : bakeTrigger
                            ? "border-[#D2E3FC] bg-[#E8F0FE]/45"
                            : "border-[#E8EAED] bg-[#F8F9FA]/60"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#202124]">
                              {item.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                                stock.isFullyExpired
                                  ? "bg-[#FCE8E6] text-[#D93025] ring-1 ring-[#FAD2CF]"
                                  : freshness.isExpiringSoon || stock.hasExpiredStock
                                  ? "bg-[#FEF7E0] text-[#B06000] ring-1 ring-[#FAD29C]"
                                  : "bg-[#F1F3F4] text-[#5F6368]"
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {stock.isFullyExpired
                                ? "Expired • Closeout"
                                : stock.hasExpiredStock
                                ? `${stock.expiredQuantity} expired • Closeout`
                                : freshness.isExpiringSoon &&
                                  freshness.remainingHours !== null
                                ? `Expiring Tonight (${freshness.remainingHours}h)`
                                : `${freshness.shelfLifeHours}h shelf life`}
                            </span>
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-[#202124]">
                            Sell ₹{item.selling_price_inr.toLocaleString("en-IN")}{" "}
                            / {item.unit}
                          </div>
                          <div className="mt-0.5 text-sm text-[#5F6368]">
                            Batch trigger: ≤ {item.batch_trigger_threshold}{" "}
                            {item.unit}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-mono text-sm font-semibold text-[#202124]">
                            {stock.hasExpiredStock
                              ? `${stock.sellableQuantity} sellable ${item.unit}`
                              : `${item.qty_in_stock} ${item.unit}`}
                          </span>
                          {stock.hasExpiredStock && (
                            <span className="font-mono text-sm font-semibold text-[#D93025]">
                              {stock.expiredQuantity} expired
                            </span>
                          )}
                          {stock.isFullyExpired ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-sm font-semibold text-[#D93025] ring-1 ring-[#FAD2CF]">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              0 Sellable • Closeout
                            </span>
                          ) : bakeTrigger ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-sm font-semibold text-[#1A73E8] ring-1 ring-[#D2E3FC]">
                              <Flame className="h-3.5 w-3.5" />
                              Selling Fast • Bake Batch
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-medium text-[#1E8E3E]">
                              Ready to Sell
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Compact Collapsible Daily Stock Movement Register (IN / OUT) */}
              <div className="mt-1 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMovementsOpen((prev) => !prev)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 bg-[#F8F9FA] px-3 py-2 text-left hover:bg-[#F1F3F4]/70 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#1A73E8]" />
                    <span className="text-sm font-semibold text-[#202124]">
                      Today&apos;s Stock Movements (IN / OUT)
                    </span>
                    <span className="shrink-0 rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-sm font-semibold text-[#1A73E8]">
                      {todayStockMovements.length} Today
                    </span>
                  </div>
                  {movementsOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#5F6368]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#5F6368]" />
                  )}
                </button>

                {movementsOpen && (
                  <div className="flex flex-col gap-2.5 border-t border-[#E8EAED] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-full border border-[#E8EAED] bg-[#F8F9FA] p-1">
                        <button
                          type="button"
                          onClick={() => setMovementScope("today")}
                          className={`min-h-10 rounded-full px-3 py-1 text-sm font-semibold cursor-pointer ${
                            movementScope === "today"
                              ? "bg-[#FFFFFF] text-[#1A73E8] shadow-2xs"
                              : "text-[#5F6368] hover:text-[#202124]"
                          }`}
                        >
                          Today ({todayStockMovements.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMovementScope("all")}
                          className={`min-h-10 rounded-full px-3 py-1 text-sm font-semibold cursor-pointer ${
                            movementScope === "all"
                              ? "bg-[#FFFFFF] text-[#1A73E8] shadow-2xs"
                              : "text-[#5F6368] hover:text-[#202124]"
                          }`}
                        >
                          All Dates ({allStockMovements.length})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={onOpenExport}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-[#1A73E8] hover:underline cursor-pointer"
                      >
                        <FileSpreadsheet className="h-4 w-4" />
                        Export Register CSV
                      </button>
                    </div>

                    {displayedMovements.length === 0 ? (
                      <div className="rounded-lg bg-[#F8F9FA] px-3 py-3 text-center text-sm text-[#5F6368]">
                        No stock movements logged for {movementScope === "today" ? "today yet" : "this bakery yet"}.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {displayedMovements.slice(0, 15).map((mov) => {
                          const isIn = mov.direction === "IN";
                          const movDate = mov.dateIst || getIstDateKey(mov.timestamp);
                          const timeLabel = new Intl.DateTimeFormat("en-IN", {
                            timeZone: "Asia/Kolkata",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          }).format(new Date(mov.timestamp));
                          return (
                            <div
                              key={mov.id}
                              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#E8EAED] bg-[#F8F9FA]/50 px-3 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-sm text-[#5F6368]">
                                    {movDate === todayIst ? `Today ${timeLabel}` : movDate}
                                  </span>
                                  <span className="rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-2 py-0.5 text-sm font-medium text-[#5F6368]">
                                    {mov.channel}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-sm font-semibold text-[#202124] break-words">
                                  {mov.itemName}{" "}
                                  <span className="font-normal text-[#5F6368]">
                                    • {mov.partyName}
                                  </span>
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-0.5">
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 font-mono text-sm font-semibold ${
                                    isIn
                                      ? "bg-[#E6F4EA] text-[#1E8E3E]"
                                      : "bg-[#FCE8E6] text-[#C5221F]"
                                  }`}
                                >
                                  {isIn ? "+" : "-"}
                                  {mov.quantity} {mov.unit} ({mov.direction})
                                </span>
                                <span className="font-mono text-sm text-[#5F6368]">
                                  ₹{mov.amountInr.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === "suppliers" ? (
            <div className="flex flex-col gap-3">
              {/* Crisp White Owner Payment Reminders Alert Banner */}
              {supplierAlerts.length > 0 && (
                <div className="rounded-xl border border-[#FAD29C] bg-[#FEF7E0]/65 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <BellRing className="h-4 w-4 shrink-0 text-[#E37400]" />
                      <span className="text-sm font-semibold text-[#202124]">
                        Owner Payment Reminders (5d &amp; 3d Before Due)
                      </span>
                    </div>
                    <span className="rounded-full bg-[#FFFFFF] px-2.5 py-0.5 text-sm font-semibold text-[#B06000] ring-1 ring-[#FAD29C]">
                      {supplierAlerts.length} Due Soon
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {supplierAlerts.map((alert) => {
                      const supRecord = db.suppliers.find(
                        (s) => s.supplier_id === alert.supplier_id
                      );
                      const isUrgent =
                        alert.tier === "due_3d" ||
                        alert.tier === "due_today" ||
                        alert.tier === "overdue";
                      return (
                        <div
                          key={`alert_${alert.supplier_id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-[#202124]">
                                {alert.name}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                                  isUrgent
                                    ? "bg-[#FCE8E6] text-[#D93025]"
                                    : "bg-[#FEF7E0] text-[#B06000]"
                                }`}
                              >
                                <Clock className="h-3.5 w-3.5" />
                                {alert.badgeLabel}
                              </span>
                            </div>
                            <div className="mt-0.5 text-sm font-mono text-[#5F6368]">
                              Payable: ₹{alert.balanceInr.toLocaleString("en-IN")}
                            </div>
                          </div>

                          {supRecord && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onLogSupplierPayment(supRecord)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              Log Payment
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#5F6368]">
                <span>Payables • Money to Give (15-Day Cycle)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenScanner("supplier_challan")}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-medium text-[#1A73E8] hover:bg-[#D2E3FC]/70 cursor-pointer"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    Scan Challan
                  </button>
                  <span className="font-mono font-semibold text-[#D93025]">
                    Total: ₹
                    {db.suppliers
                      .reduce((s, x) => s + x.pending_payable_inr, 0)
                      .toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {db.suppliers.map((sup) => {
                const hasPayable = sup.pending_payable_inr > 0;
                const supMeta = creditReminders?.allSuppliers.find(
                  (s) => s.supplier_id === sup.supplier_id
                );
                return (
                  <div
                    key={sup.supplier_id}
                    className={`rounded-xl border p-3 ${
                      supMeta?.tone === "red"
                        ? "border-[#FAD2CF] bg-[#FCE8E6]/30"
                        : supMeta?.tone === "amber"
                        ? "border-[#FAD29C] bg-[#FEF7E0]/35"
                        : "border-[#E8EAED] bg-[#F8F9FA]/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#202124]">
                            {sup.name}
                          </span>
                          {hasPayable && supMeta && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                                supMeta.tone === "red"
                                  ? "bg-[#FCE8E6] text-[#D93025]"
                                  : supMeta.tone === "amber"
                                  ? "bg-[#FEF7E0] text-[#B06000]"
                                  : "bg-[#E6F4EA] text-[#1E8E3E]"
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5" />
                              {supMeta.shortLabel}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm text-[#5F6368]">
                          {sup.items_supplied}
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#1A73E8]">
                          <Phone className="h-3.5 w-3.5" />
                          {sup.phone}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 font-mono text-sm font-bold ${
                            hasPayable
                              ? "bg-[#FCE8E6] text-[#D93025]"
                              : "bg-[#E6F4EA] text-[#1E8E3E]"
                          }`}
                        >
                          To Pay: ₹
                          {sup.pending_payable_inr.toLocaleString("en-IN")}
                        </span>
                        {hasPayable && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onLogSupplierPayment(sup)}
                            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[#D2E3FC] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Log Payment
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : activeTab === "retailers" ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#5F6368]">
                <span>Receivables • Money to Take (15-Day Cycle)</span>
                <span className="font-mono font-semibold text-[#1A73E8]">
                  Total: ₹
                  {db.retailers
                    .reduce((s, x) => s + x.current_balance_inr, 0)
                    .toLocaleString("en-IN")}
                </span>
              </div>

              {db.retailers.map((buyer) => {
                const buyerMeta = creditReminders?.allRetailers.find(
                  (r) => r.buyer_id === buyer.buyer_id
                );
                const isOverdue = buyerMeta?.status === "overdue" || buyerMeta?.status === "due_today";
                const isNudgeDue = buyerMeta?.status === "friendly_nudge_due";
                const pct = Math.min(
                  100,
                  Math.round(
                    (buyer.current_balance_inr / buyer.credit_limit_inr) * 100
                  )
                );

                return (
                  <div
                    key={buyer.buyer_id}
                    className={`rounded-xl border p-3 ${
                      isOverdue
                        ? "border-[#FAD2CF] bg-[#FCE8E6]/35"
                        : isNudgeDue
                        ? "border-[#FAD29C] bg-[#FEF7E0]/35"
                        : "border-[#E8EAED] bg-[#F8F9FA]/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#202124]">
                            {buyer.name}
                          </span>
                          {buyer.current_balance_inr <= 0 ? (
                            <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-medium text-[#1E8E3E]">
                              Settled (₹0)
                            </span>
                          ) : isOverdue ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-sm font-semibold text-[#D93025]">
                              <Clock className="h-3.5 w-3.5" />
                              {buyerMeta?.badgeLabel}
                            </span>
                          ) : isNudgeDue ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-sm font-semibold text-[#B06000] ring-1 ring-[#FAD29C]">
                              <Clock className="h-3.5 w-3.5" />
                              {buyerMeta?.shortLabel} · Friendly Nudge Due
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-medium text-[#1E8E3E]">
                              <Clock className="h-3.5 w-3.5" />
                              {buyerMeta?.shortLabel ?? "Within Cycle"}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-[#5F6368]">
                          <span>
                            Limit: ₹{buyer.credit_limit_inr.toLocaleString("en-IN")}{" "}
                            ({pct}% used)
                          </span>
                          {buyer.phone && (
                            <span className="inline-flex items-center gap-1 font-mono text-sm text-[#1A73E8]">
                              <Phone className="h-3.5 w-3.5" />
                              {buyer.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-medium text-[#5F6368]">
                          To Collect
                        </div>
                        <div className="font-mono text-sm font-bold text-[#202124]">
                          ₹{buyer.current_balance_inr.toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E8EAED]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOverdue
                            ? "bg-[#D93025]"
                            : isNudgeDue || pct > 80
                            ? "bg-[#F9AB00]"
                            : "bg-[#1E8E3E]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenChallanForRetailer(buyer)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Challan / Invoice
                      </button>
                      {buyer.current_balance_inr > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsAppNudge(buyer)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-3.5 py-1.5 text-sm font-semibold text-[#1E8E3E] hover:bg-[#1E8E3E] hover:text-white transition-colors cursor-pointer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp Nudge
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : activeTab === "khata" ? (
            <div className="flex flex-col gap-3">
              {/* Today's Profit & Cashflow Pulse Strip */}
              {(() => {
                const pulse = computeDailyProfitAndCashflowPulse(db);
                return (
                  <div className="rounded-xl border border-[#D2E3FC] bg-[#F8F9FA] px-3 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Activity className="h-4 w-4 text-[#1A73E8]" />
                        <span className="text-sm font-semibold text-[#202124]">
                          Today&apos;s Pulse
                        </span>
                        <span className="text-sm text-[#5F6368]">
                          ({pulse.todaysTxnCount} today)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={onOpenDailyPulse}
                          className="min-h-10 rounded-full border border-[#D2E3FC] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] cursor-pointer"
                        >
                          Full Pulse
                        </button>
                        <button
                          type="button"
                          onClick={onOpenExport}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-semibold text-[#202124] hover:bg-[#F1F3F4] cursor-pointer"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 text-[#1A73E8]" />
                          Export CSV / GST
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-sm">
                      <div>
                        <span className="text-[#5F6368]">Sales</span>
                        <div className="font-mono font-semibold text-[#202124]">
                          ₹{pulse.todaysGrossSalesInr.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div>
                        <span className="text-[#5F6368]">Collected</span>
                        <div className="font-mono font-semibold text-[#1E8E3E]">
                          +₹{pulse.cashCollectedTodayInr.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div>
                        <span className="text-[#5F6368]">Outflows</span>
                        <div className="font-mono font-semibold text-[#D93025]">
                          -₹{pulse.todaysOutflowsInr.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div>
                        <span className="text-[#5F6368]">Net Flow</span>
                        <div
                          className={`font-mono font-semibold ${
                            pulse.netDailyCashflowInr < 0
                              ? "text-[#D93025]"
                              : "text-[#1A73E8]"
                          }`}
                        >
                          {pulse.netDailyCashflowInr >= 0 ? "+" : "-"}₹
                          {Math.abs(pulse.netDailyCashflowInr).toLocaleString(
                            "en-IN"
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Top 3-Card Mini Summary Bar */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/55 px-3 py-2.5">
                  <div className="text-sm font-medium text-[#1E8E3E]">
                    Money In
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#1E8E3E]">
                    +₹{moneyIn.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-xl border border-[#FAD2CF] bg-[#FCE8E6]/55 px-3 py-2.5">
                  <div className="text-sm font-medium text-[#D93025]">
                    Money Out
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#D93025]">
                    -₹{moneyOut.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D2E3FC] bg-[#E8F0FE]/60 px-3 py-2.5">
                  <div className="text-sm font-medium text-[#1A73E8]">
                    Net Cashflow
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#1A73E8]">
                    {netCashflow >= 0 ? "+" : "-"}₹
                    {Math.abs(netCashflow).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "retailers_in", label: "Retailers In" },
                    { id: "counter_sales", label: "Counter Sales" },
                    { id: "suppliers_out", label: "Suppliers Out" },
                  ] as const
                ).map((chip) => {
                  const active = khataFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setKhataFilter(chip.id)}
                      className={`min-h-10 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[#1A73E8] text-white"
                          : "bg-[#F8F9FA] text-[#5F6368] border border-[#E8EAED] hover:text-[#202124]"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Chronological Ledger List */}
              <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-0.5">
                {filteredKhata.map((entry) => {
                  const isCreditSale =
                    entry.category === "retailer_credit_sale";
                  const isUndone = entry.status === "undone";
                  const isIncoming =
                    !isCreditSale && entry.direction === "in";
                  const matchedReceivable =
                    isCreditSale && !isUndone
                      ? db.retailers.find(
                          (r) =>
                            r.name.toLowerCase() ===
                              entry.party_name.toLowerCase() &&
                            r.current_balance_inr > 0
                        )
                      : undefined;

                  return (
                    <div
                      key={entry.txn_id}
                      className={`flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 rounded-xl border p-3 ${
                        isUndone
                          ? "border-[#E8EAED] bg-[#F1F3F4]/70 opacity-65"
                          : "border-[#E8EAED] bg-[#F8F9FA]/60"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {isCreditSale ? (
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F1F3F4] text-[#5F6368]">
                            <Tag className="h-3.5 w-3.5" />
                          </div>
                        ) : isIncoming ? (
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E6F4EA] text-[#1E8E3E]">
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          </div>
                        ) : (
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FCE8E6] text-[#D93025]">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-sm font-semibold text-[#202124] ${
                                isUndone ? "line-through" : ""
                              }`}
                            >
                              {entry.party_name}
                            </span>
                            {isCreditSale && (
                              <span className="rounded-full bg-[#F1F3F4] px-2.5 py-0.5 text-sm font-medium text-[#5F6368]">
                                Credit Sale
                              </span>
                            )}
                            {isUndone && (
                              <span className="rounded bg-[#FCE8E6] px-2 py-0.5 text-sm font-semibold text-[#D93025]">
                                UNDONE
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm text-[#5F6368] break-words">
                            {entry.description}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#5F6368]">
                            <span className="rounded bg-[#FFFFFF] px-2 py-0.5 ring-1 ring-[#E8EAED]">
                              {entry.payment_mode}
                            </span>
                            <span>
                              {new Date(entry.created_at).toLocaleDateString(
                                "en-IN",
                                { day: "2-digit", month: "short" }
                              )}
                            </span>
                            {isCreditSale && !isUndone && (
                              <button
                                type="button"
                                onClick={() => onOpenChallanForKhataEntry(entry)}
                                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3 py-1 text-sm font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Challan / Invoice
                              </button>
                            )}
                            {matchedReceivable && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWhatsAppNudge(matchedReceivable)
                                }
                                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-3 py-1 text-sm font-semibold text-[#1E8E3E] hover:bg-[#1E8E3E] hover:text-white transition-colors cursor-pointer"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp Nudge
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`font-mono text-sm font-bold ${
                            isUndone
                              ? "text-[#5F6368] line-through"
                              : isCreditSale
                              ? "text-[#5F6368]"
                              : isIncoming
                              ? "text-[#1E8E3E]"
                              : "text-[#D93025]"
                          }`}
                        >
                          {isCreditSale ? "" : isIncoming ? "+" : "-"}₹
                          {entry.amount_inr.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#5F6368]">
                <span>BESCOM, BWSSB, Rent &amp; Utilities</span>
                <button
                  type="button"
                  onClick={() => onOpenScanner("utility_bill")}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-medium text-[#1A73E8] hover:bg-[#D2E3FC]/70 cursor-pointer"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  Scan Utility Bill
                </button>
              </div>
              {db.utility_bills.map((bill) => {
                const isDue = bill.status === "due";
                return (
                  <div
                    key={bill.bill_id}
                    className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-3 ${
                      isDue
                        ? "border-[#FAD29C] bg-[#FEF7E0]/45"
                        : "border-[#E8EAED] bg-[#F8F9FA]/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#202124]">
                          {bill.name}
                        </span>
                        {isDue ? (
                          <span className="rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-sm font-semibold text-[#D93025]">
                            Due
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-medium text-[#1E8E3E]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Paid
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-sm text-[#5F6368]">
                        Due date: {bill.due_date}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#202124]">
                        ₹{bill.amount_inr.toLocaleString("en-IN")}
                      </span>
                      {isDue && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onPayBill(bill.name)}
                          className="min-h-10 rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-3.5 py-1.5 text-sm font-medium text-[#1E8E3E] hover:bg-[#1E8E3E] hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
