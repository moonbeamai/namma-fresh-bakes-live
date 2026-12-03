"use client";

import { useMemo, useState } from "react";
import {
  Moon,
  Sunrise,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Mic,
  ClipboardList,
  FileText,
} from "lucide-react";
import { computeAllCreditReminders } from "@/lib/creditReminders";
import type {
  BakeryDatabase,
  OvernightOrder,
  UserRole,
} from "@/types/bakery";

interface OvernightOrdersBarProps {
  db: BakeryDatabase | null;
  role: UserRole;
  isBusy: boolean;
  briefingOpen?: boolean;
  onBriefingOpenChange?: (open: boolean) => void;
  highlightBar?: boolean;
  onCaptureOvernightOrder: (payload: {
    retailerName: string;
    items: { itemName: string; quantity: number }[];
    language: string;
  }) => Promise<boolean>;
  onDispatchOvernightOrders: () => Promise<boolean>;
  onOpenChallanForOrder?: (order: OvernightOrder) => void;
}

interface OrderDraftRow {
  rowId: string;
  itemName: string;
  quantity: number;
}

const DEFAULT_RETAILER_OPTIONS = [
  "Ramesh Cafe",
  "Ganesh Tea Stall",
  "Sri Sai Caterers",
  "Sri Krishna Bakery",
];

export function OvernightOrdersBar({
  db,
  role,
  isBusy,
  briefingOpen: controlledBriefingOpen,
  onBriefingOpenChange,
  highlightBar = false,
  onCaptureOvernightOrder,
  onDispatchOvernightOrders,
  onOpenChallanForOrder,
}: OvernightOrdersBarProps) {
  const [deskOpen, setDeskOpen] = useState(false);
  const [internalBriefingOpen, setInternalBriefingOpen] = useState(false);
  const briefingOpen = controlledBriefingOpen ?? internalBriefingOpen;
  const setBriefingOpen = (next: boolean) => {
    setInternalBriefingOpen(next);
    onBriefingOpenChange?.(next);
  };
  const [confirmDispatch, setConfirmDispatch] = useState(false);

  // Overnight Order Desk form state
  const [selectedRetailer, setSelectedRetailer] = useState("Ramesh Cafe");
  const [customRetailer, setCustomRetailer] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [rows, setRows] = useState<OrderDraftRow[]>([
    { rowId: "row_1", itemName: "Buns", quantity: 30 },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  const bakedProducts = useMemo(
    () => db?.baked_products ?? [],
    [db?.baked_products]
  );

  const retailerOptions = useMemo(() => {
    const names = new Set(DEFAULT_RETAILER_OPTIONS);
    for (const r of db?.retailers ?? []) {
      names.add(r.name);
    }
    return Array.from(names);
  }, [db?.retailers]);

  const pendingOrders = useMemo(
    () =>
      (db?.overnight_orders ?? []).filter(
        (o) => o.status === "pending_morning"
      ),
    [db?.overnight_orders]
  );

  const totalPiecesQueued = useMemo(
    () =>
      pendingOrders.reduce(
        (sum, order) =>
          sum + order.items.reduce((itemSum, i) => itemSum + i.quantity, 0),
        0
      ),
    [pendingOrders]
  );

  const totalPendingValue = useMemo(
    () => pendingOrders.reduce((sum, order) => sum + order.totalAmount, 0),
    [pendingOrders]
  );

  const supplierAlertsCount = useMemo(
    () =>
      db ? computeAllCreditReminders(db).supplierPaymentReminders.length : 0,
    [db]
  );

  const aggregatedItems = useMemo(() => {
    const map = new Map<
      string,
      {
        itemName: string;
        totalQuantity: number;
        unit: string;
        subtotalInr: number;
        currentStock: number;
        shortfall: number;
      }
    >();

    for (const order of pendingOrders) {
      for (const line of order.items) {
        const baked = bakedProducts.find(
          (p) => p.name.toLowerCase() === line.itemName.toLowerCase()
        );
        const currentStock = baked?.qty_in_stock ?? 0;
        const existing = map.get(line.itemName);
        if (existing) {
          existing.totalQuantity += line.quantity;
          existing.subtotalInr += Math.round(line.quantity * line.unitPrice);
          existing.shortfall = Math.max(0, existing.totalQuantity - currentStock);
        } else {
          map.set(line.itemName, {
            itemName: line.itemName,
            totalQuantity: line.quantity,
            unit: line.unit,
            subtotalInr: Math.round(line.quantity * line.unitPrice),
            currentStock,
            shortfall: Math.max(0, line.quantity - currentStock),
          });
        }
      }
    }

    return Array.from(map.values());
  }, [bakedProducts, pendingOrders]);

  const hasStockShortfall = aggregatedItems.some((item) => item.shortfall > 0);

  const draftTotalInr = useMemo(() => {
    return rows.reduce((sum, row) => {
      const product = bakedProducts.find((p) => p.name === row.itemName);
      const price = product?.selling_price_inr ?? 0;
      const qty = Number.isFinite(row.quantity) && row.quantity > 0 ? row.quantity : 0;
      return sum + Math.round(price * qty);
    }, 0);
  }, [bakedProducts, rows]);

  const openDeskModal = () => {
    setFormError(null);
    setSelectedRetailer(retailerOptions[0] ?? "Ramesh Cafe");
    setCustomRetailer("");
    setRows([
      {
        rowId: `row_${Date.now()}`,
        itemName: bakedProducts[0]?.name ?? "Buns",
        quantity: 30,
      },
    ]);
    setDeskOpen(true);
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `row_${Date.now()}_${prev.length}`,
        itemName: bakedProducts[0]?.name ?? "Buns",
        quantity: 20,
      },
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const handleSubmitDeskOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const retailerName =
      selectedRetailer === "__custom__"
        ? customRetailer.trim()
        : selectedRetailer.trim();

    if (!retailerName) {
      setFormError("Please enter a retailer or bakery name.");
      return;
    }

    const validItems = rows
      .map((r) => ({
        itemName: r.itemName,
        quantity: Number(r.quantity),
      }))
      .filter((r) => r.itemName && Number.isFinite(r.quantity) && r.quantity > 0);

    if (validItems.length === 0) {
      setFormError("Add at least one baked item with a positive quantity.");
      return;
    }

    const ok = await onCaptureOvernightOrder({
      retailerName,
      items: validItems,
      language,
    });
    if (ok) {
      setDeskOpen(false);
    } else {
      setFormError("Failed to save overnight order. Please verify items.");
    }
  };

  const handleConfirmDispatch = async () => {
    const ok = await onDispatchOvernightOrders();
    if (ok) {
      setConfirmDispatch(false);
      setBriefingOpen(false);
    }
  };

  return (
    <>
      {/* Compact Workspace Top Bar */}
      <section
        className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xs overflow-x-hidden transition-all ${
          highlightBar
            ? "border-[#1A73E8] bg-[#E8F0FE]/35 ring-2 ring-[#1A73E8]/30"
            : "border-[#E8EAED] bg-[#FFFFFF]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] border border-[#D2E3FC]">
            <Moon className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs sm:text-sm font-semibold text-[#202124]">
                Overnight Order Capture Desk &amp; Morning Briefing
              </h2>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  pendingOrders.length > 0
                    ? "bg-[#FEF7E0] text-[#E37400] ring-1 ring-[#FAD29C]"
                    : "bg-[#E6F4EA] text-[#1E8E3E] ring-1 ring-[#CEEAD6]"
                }`}
              >
                {pendingOrders.length} Pending{" "}
                {pendingOrders.length === 1 ? "Order" : "Orders"}
              </span>
              <span className="inline-flex items-center rounded-full bg-[#E8F0FE] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1A73E8]">
                {totalPiecesQueued} pcs queued
              </span>
              {totalPendingValue > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#F8F9FA] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#202124] ring-1 ring-[#E8EAED]">
                  ₹{totalPendingValue.toLocaleString("en-IN")}
                </span>
              )}
              {supplierAlertsCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#D93025] ring-1 ring-[#FAD2CF]">
                  {supplierAlertsCount} Supplier{" "}
                  {supplierAlertsCount === 1 ? "Due" : "Dues"} ≤5d
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[#5F6368]">
              Late-night orders stay queued as{" "}
              <span className="font-mono text-[#202124]">pending_morning</span>{" "}
              until morning dispatch to Khata &amp; Inventory.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={openDeskModal}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#202124] transition-colors hover:bg-[#F8F9FA] hover:border-[#1A73E8]/50 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#1A73E8]" />
            Overnight Order Desk
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setConfirmDispatch(false);
              setBriefingOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
          >
            <Sunrise className="h-3.5 w-3.5" />
            Morning Briefing
          </button>
        </div>
      </section>

      {/* Overnight Order Desk Modal */}
      {deskOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Overnight Order Desk"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E8EAED] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8]">
                  <Moon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">
                    Overnight Order Capture Desk
                  </h3>
                  <p className="text-xs text-[#5F6368]">
                    Queue a late-night buyer order for tomorrow morning&apos;s batch
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeskOpen(false)}
                className="rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] cursor-pointer"
                aria-label="Close Overnight Order Desk"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitDeskOrder} className="mt-4 flex flex-col gap-4">
              {formError && (
                <div className="rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs text-[#D93025]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                    Retailer / Buyer
                  </label>
                  <select
                    value={selectedRetailer}
                    onChange={(e) => setSelectedRetailer(e.target.value)}
                    className="w-full rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#202124] focus:border-[#1A73E8] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    {retailerOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom Retailer...</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                    Order Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#202124] focus:border-[#1A73E8] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    <option value="en-IN">English (en-IN)</option>
                    <option value="kn-IN">Kannada (kn-IN)</option>
                    <option value="hi-IN">Hindi (hi-IN)</option>
                    <option value="ta-IN">Tamil (ta-IN)</option>
                    <option value="te-IN">Telugu (te-IN)</option>
                  </select>
                </div>
              </div>

              {selectedRetailer === "__custom__" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                    Custom Retailer Name
                  </label>
                  <input
                    type="text"
                    value={customRetailer}
                    onChange={(e) => setCustomRetailer(e.target.value)}
                    placeholder="e.g., Basaveshwara Tea Corner"
                    className="w-full rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-xs text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>
              )}

              {/* Baked Item Rows */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#5F6368]">
                    Baked Items for Morning Batch
                  </span>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[11px] font-semibold text-[#1A73E8] hover:bg-[#D2E3FC] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Add Item
                  </button>
                </div>

                <div className="flex flex-col gap-2 max-h-52 overflow-y-auto pr-0.5">
                  {rows.map((row) => {
                    const matched = bakedProducts.find(
                      (p) => p.name === row.itemName
                    );
                    const rowSubtotal =
                      (matched?.selling_price_inr ?? 0) *
                      (Number.isFinite(row.quantity) && row.quantity > 0
                        ? row.quantity
                        : 0);

                    return (
                      <div
                        key={row.rowId}
                        className="flex items-center gap-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2"
                      >
                        <select
                          value={row.itemName}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowId === row.rowId
                                  ? { ...r, itemName: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="flex-1 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                        >
                          {bakedProducts.map((item) => (
                            <option key={item.item_id} value={item.name}>
                              {item.name} (₹{item.selling_price_inr}/{item.unit})
                            </option>
                          ))}
                        </select>

                        <input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.rowId === row.rowId
                                  ? { ...r, quantity: Number(e.target.value) }
                                  : r
                              )
                            )
                          }
                          className="w-20 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                          aria-label="Quantity"
                        />

                        <span className="w-16 text-right font-mono text-xs font-semibold text-[#202124]">
                          ₹{rowSubtotal.toLocaleString("en-IN")}
                        </span>

                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.rowId)}
                            className="rounded-lg p-1 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#D93025] cursor-pointer"
                            aria-label="Remove item row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E8EAED] pt-3">
                <div>
                  <span className="text-[11px] text-[#5F6368]">
                    Estimated Morning Order Total
                  </span>
                  <div className="font-mono text-base font-bold text-[#202124]">
                    ₹{draftTotalInr.toLocaleString("en-IN")}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeskOpen(false)}
                    className="rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#5F6368] hover:bg-[#F8F9FA] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
                  >
                    Queue for Morning
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Morning Briefing Modal */}
      {briefingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Morning Briefing"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-5 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-[#E8EAED] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF7E0] text-[#E37400] border border-[#FAD29C]">
                  <Sunrise className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">
                    Morning Production &amp; Dispatch Briefing
                  </h3>
                  <p className="text-xs text-[#5F6368]">
                    Aggregated overnight pre-orders ready for morning bake &amp; Khata dispatch
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBriefingOpen(false)}
                className="rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] cursor-pointer"
                aria-label="Close Morning Briefing"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-4 overflow-y-auto pr-0.5">
              {/* Summary Metrics */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
                  <div className="text-[11px] font-medium text-[#5F6368]">
                    Pending Orders
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-[#202124]">
                    {pendingOrders.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D2E3FC] bg-[#E8F0FE]/60 p-3">
                  <div className="text-[11px] font-medium text-[#1A73E8]">
                    Total Pieces to Prep
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-[#1A73E8]">
                    {totalPiecesQueued} pcs
                  </div>
                </div>
                <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/60 p-3">
                  <div className="text-[11px] font-medium text-[#1E8E3E]">
                    Morning Order Value
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-[#1E8E3E]">
                    ₹{totalPendingValue.toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              {pendingOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E8EAED] bg-[#F8F9FA] px-4 py-10 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-[#1E8E3E]" />
                  <p className="mt-2 text-sm font-medium text-[#202124]">
                    All Overnight Orders Dispatched
                  </p>
                  <p className="mt-1 text-xs text-[#5F6368]">
                    Use the Overnight Order Desk or Gemini voice to queue new orders for tomorrow morning.
                  </p>
                </div>
              ) : (
                <>
                  {/* Aggregated Baked Items */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5F6368]">
                      Aggregated Baked Items to Prepare
                    </h4>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {aggregatedItems.map((agg) => (
                        <div
                          key={agg.itemName}
                          className={`rounded-xl border p-3 ${
                            agg.shortfall > 0
                              ? "border-[#FAD2CF] bg-[#FCE8E6]/50"
                              : "border-[#E8EAED] bg-[#F8F9FA]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#202124]">
                              {agg.itemName}
                            </span>
                            <span className="font-mono text-xs font-bold text-[#1A73E8]">
                              {agg.totalQuantity} {agg.unit}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px]">
                            <span className="text-[#5F6368]">
                              Stock: {agg.currentStock} {agg.unit}
                            </span>
                            {agg.shortfall > 0 ? (
                              <span className="font-semibold text-[#D93025]">
                                Short {agg.shortfall}
                              </span>
                            ) : (
                              <span className="font-medium text-[#1E8E3E]">
                                Ready
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pending Morning Collections */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5F6368]">
                      Pending Morning Collections
                    </h4>
                    <div className="flex flex-col gap-2">
                      {pendingOrders.map((order) => (
                        <div
                          key={order.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] p-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[#202124]">
                                {order.retailerName}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F3F4] px-2 py-0.5 text-[10px] font-medium text-[#5F6368]">
                                {order.source === "voice" ? (
                                  <Mic className="h-2.5 w-2.5 text-[#1A73E8]" />
                                ) : (
                                  <ClipboardList className="h-2.5 w-2.5 text-[#5F6368]" />
                                )}
                                {order.source === "voice" ? "Voice" : "Desk"}
                              </span>
                              <span className="rounded bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-[10px] text-[#5F6368] ring-1 ring-[#E8EAED]">
                                {order.language}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#5F6368]">
                              {order.items
                                .map(
                                  (i) => `${i.quantity} ${i.unit} ${i.itemName}`
                                )
                                .join(" · ")}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className="font-mono text-xs font-bold text-[#202124]">
                              ₹{order.totalAmount.toLocaleString("en-IN")}
                            </span>
                            {onOpenChallanForOrder && (
                              <button
                                type="button"
                                onClick={() => onOpenChallanForOrder(order)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors cursor-pointer"
                              >
                                <FileText className="h-2.5 w-2.5" />
                                Challan / Invoice
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer Actions with Owner Confirmation */}
            <div className="mt-4 border-t border-[#E8EAED] pt-3">
              {hasStockShortfall && pendingOrders.length > 0 && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs text-[#D93025]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    One or more baked products do not have enough stock for morning dispatch. Log a fresh baked batch first.
                  </span>
                </div>
              )}

              {confirmDispatch && pendingOrders.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FAD29C] bg-[#FEF7E0]/75 p-3">
                  <div className="flex items-center gap-2 text-xs text-[#202124]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#E37400]" />
                    <span>
                      <strong>Owner Confirmation ({role}):</strong> Deduct{" "}
                      <strong>{totalPiecesQueued} pcs</strong> from Baked
                      Products and post{" "}
                      <strong>
                        ₹{totalPendingValue.toLocaleString("en-IN")}
                      </strong>{" "}
                      to Retailers &amp; Khata?
                    </span>
                  </div>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDispatch(false)}
                      className="rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#5F6368] hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConfirmDispatch()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#187734] disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm Dispatch
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBriefingOpen(false)}
                    className="rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#5F6368] hover:bg-[#F8F9FA] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={
                      isBusy || pendingOrders.length === 0 || hasStockShortfall
                    }
                    onClick={() => setConfirmDispatch(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#187734] disabled:opacity-45 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Dispatch &amp; Post to Khata
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
