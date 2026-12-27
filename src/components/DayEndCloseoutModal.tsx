"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  IndianRupee,
  Loader2,
  Moon,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  computeBakedProductStock,
  estimateBatchUnitCost,
  getBakedFreshnessStatus,
  roundQty3,
} from "@/lib/bakeryRecipes";
import type { BakeryDatabase, WastageDisposition } from "@/types/bakery";

interface DayEndCloseoutModalProps {
  db: BakeryDatabase | null;
  nowMs: number;
  isBusy: boolean;
  onClose: () => void;
  onConfirmCloseout: (input: {
    itemName: string;
    quantity: number;
    disposition: WastageDisposition;
    discountedUnitPrice?: number;
    notes?: string;
  }) => Promise<boolean>;
}

export function DayEndCloseoutModal({
  db,
  nowMs,
  isBusy,
  onClose,
  onConfirmCloseout,
}: DayEndCloseoutModalProps) {
  const bakedProducts = useMemo(() => db?.baked_products ?? [], [db]);
  const rawMaterials = useMemo(() => db?.raw_materials ?? [], [db]);

  const initialProduct = useMemo(() => {
    const expiringFirst = bakedProducts.find((item) => {
      const f = getBakedFreshnessStatus(item, nowMs);
      return f.isExpiringSoon || f.isExpired;
    });
    return expiringFirst?.name ?? bakedProducts[0]?.name ?? "Paneer Puff";
  }, [bakedProducts, nowMs]);

  const [selectedItem, setSelectedItem] = useState<string>(initialProduct);
  const [quantityInput, setQuantityInput] = useState<string>("12");
  const [disposition, setDisposition] =
    useState<WastageDisposition>("wastage_spoiled");
  const [customUnitPrice, setCustomUnitPrice] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const matchedBaked = useMemo(
    () =>
      bakedProducts.find(
        (b) => b.name.toLowerCase() === selectedItem.toLowerCase()
      ),
    [bakedProducts, selectedItem]
  );

  const stockBreakdown = useMemo(
    () =>
      matchedBaked
        ? computeBakedProductStock(matchedBaked, nowMs)
        : null,
    [matchedBaked, nowMs]
  );

  const freshness = stockBreakdown?.freshness ?? null;

  const qtyNum = Math.max(0, Number(quantityInput) || 0);
  const defaultClearancePrice = matchedBaked
    ? Math.max(1, Math.round(matchedBaked.selling_price_inr * 0.5))
    : 10;
  const effectiveClearancePrice =
    customUnitPrice.trim() !== "" && Number(customUnitPrice) > 0
      ? Number(customUnitPrice)
      : defaultClearancePrice;

  const bomEstimate = useMemo(
    () => estimateBatchUnitCost(selectedItem, 100, rawMaterials),
    [selectedItem, rawMaterials]
  );

  const unitCostInr = matchedBaked
    ? bomEstimate.recipeFound && bomEstimate.costPerUnitInr > 0
      ? bomEstimate.costPerUnitInr
      : matchedBaked.selling_price_inr * 0.55
    : 12;

  const grossCostInr = qtyNum > 0 ? Math.max(1, Math.round(unitCostInr * qtyNum)) : 0;
  const recoveredAmountInr =
    disposition === "clearance_discount" && qtyNum > 0
      ? Math.max(0, Math.round(effectiveClearancePrice * qtyNum))
      : 0;
  const estimatedLossInr =
    disposition === "wastage_spoiled"
      ? grossCostInr
      : Math.max(0, grossCostInr - recoveredAmountInr);

  const availableQty = matchedBaked?.qty_in_stock ?? 0;
  const remainingAfter = Math.max(0, roundQty3(availableQty - qtyNum));

  const handleProductChange = (name: string) => {
    setSelectedItem(name);
    setCustomUnitPrice("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0 || isBusy || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirmCloseout({
        itemName: selectedItem,
        quantity: qtyNum,
        disposition,
        ...(disposition === "clearance_discount"
          ? { discountedUnitPrice: effectiveClearancePrice }
          : {}),
        notes: notes.trim() || undefined,
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-end-closeout-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FAD29C] bg-[#FEF7E0] text-[#E37400]">
              <Moon className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="day-end-closeout-title"
                className="text-base font-semibold text-[#202124]"
              >
                Day-End Unsold Stock &amp; Wastage Closeout
              </h2>
              <p className="text-sm text-[#5F6368]">
                Write off expired trays or log evening clearance sales cleanly in Cloud Firestore
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#E8EAED]/70 cursor-pointer"
            aria-label="Close Day-End Closeout modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Baked Product Selector & Unsold Qty */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="closeout-item-select"
                className="block text-sm font-semibold text-[#5F6368] mb-1.5"
              >
                Unsold Baked Product
              </label>
              <select
                id="closeout-item-select"
                value={selectedItem}
                onChange={(e) => handleProductChange(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none"
              >
                {bakedProducts.map((item) => (
                  <option key={item.item_id} value={item.name}>
                    {item.name} ({item.qty_in_stock} {item.unit} left)
                  </option>
                ))}
              </select>
              {matchedBaked && stockBreakdown && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-[#5F6368]">
                  <span>
                    Sellable:{" "}
                    <strong className="font-mono text-[#202124]">
                      {stockBreakdown.sellableQuantity} {matchedBaked.unit}
                    </strong>
                    {stockBreakdown.expiredQuantity > 0 && (
                      <>
                        {" · "}
                        <strong className="font-mono text-[#D93025]">
                          {stockBreakdown.expiredQuantity} expired
                        </strong>
                      </>
                    )}
                  </span>
                  {freshness && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                        freshness.isExpired || stockBreakdown.hasExpiredStock
                          ? "bg-[#FCE8E6] text-[#D93025]"
                          : freshness.isExpiringSoon
                          ? "bg-[#FEF7E0] text-[#B06000]"
                          : "bg-[#F1F3F4] text-[#5F6368]"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {freshness.isExpired
                        ? "Expired"
                        : stockBreakdown.hasExpiredStock
                        ? `${stockBreakdown.expiredQuantity} expired`
                        : freshness.isExpiringSoon && freshness.remainingHours !== null
                        ? `Expiring (${freshness.remainingHours}h left)`
                        : `${freshness.shelfLifeHours}h shelf life`}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="closeout-qty-input"
                className="block text-sm font-semibold text-[#5F6368] mb-1.5"
              >
                Unsold Quantity ({matchedBaked?.unit ?? "pcs"})
              </label>
              <input
                id="closeout-qty-input"
                type="number"
                min={1}
                step={1}
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 font-mono text-sm font-semibold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                placeholder="e.g. 12"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[5, 10, 12, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuantityInput(String(preset))}
                    className={`min-h-10 rounded-full px-3 py-1 font-mono text-sm font-semibold border cursor-pointer ${
                      qtyNum === preset
                        ? "border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]"
                        : "border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368] hover:text-[#202124]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                {stockBreakdown && stockBreakdown.expiredQuantity > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuantityInput(String(stockBreakdown.expiredQuantity))}
                    className="min-h-10 rounded-full border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-1 font-mono text-sm font-semibold text-[#D93025] hover:bg-[#FAD2CF]/60 cursor-pointer"
                  >
                    Expired ({stockBreakdown.expiredQuantity})
                  </button>
                )}
                {availableQty > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuantityInput(String(availableQty))}
                    className="min-h-10 rounded-full border border-[#E8EAED] bg-[#F8F9FA] px-3 py-1 font-mono text-sm font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer"
                  >
                    All ({availableQty})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Disposition Selector */}
          <div>
            <div className="text-sm font-semibold text-[#5F6368] mb-2">
              Closeout Disposition
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDisposition("wastage_spoiled")}
                className={`flex min-h-11 items-start gap-2.5 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  disposition === "wastage_spoiled"
                    ? "border-[#D93025] bg-[#FCE8E6]/55 ring-1 ring-[#D93025]/25"
                    : "border-[#E8EAED] bg-[#FFFFFF] hover:bg-[#F8F9FA]"
                }`}
              >
                <Trash2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    disposition === "wastage_spoiled"
                      ? "text-[#D93025]"
                      : "text-[#5F6368]"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-[#202124]">
                    Log as Spoiled / Wastage
                  </div>
                  <div className="mt-0.5 text-sm text-[#5F6368]">
                    Deducts stock at ₹0 recovery &amp; updates Daily Margin loss
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDisposition("clearance_discount")}
                className={`flex min-h-11 items-start gap-2.5 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  disposition === "clearance_discount"
                    ? "border-[#1E8E3E] bg-[#E6F4EA]/60 ring-1 ring-[#1E8E3E]/25"
                    : "border-[#E8EAED] bg-[#FFFFFF] hover:bg-[#F8F9FA]"
                }`}
              >
                <Tag
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    disposition === "clearance_discount"
                      ? "text-[#1E8E3E]"
                      : "text-[#5F6368]"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-[#202124]">
                    Clearance Discount Sale
                  </div>
                  <div className="mt-0.5 text-sm text-[#5F6368]">
                    Sells unsold batch at discount &amp; posts recovered cash to Khata
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Discounted Rate (for clearance) */}
          {disposition === "clearance_discount" && (
            <div>
              <label
                htmlFor="clearance-rate-input"
                className="block text-sm font-semibold text-[#5F6368] mb-1.5"
              >
                Discounted Unit Rate (₹ / {matchedBaked?.unit ?? "pc"} — regular ₹
                {matchedBaked?.selling_price_inr ?? 0})
              </label>
              <input
                id="clearance-rate-input"
                type="number"
                min={1}
                step={1}
                value={
                  customUnitPrice !== ""
                    ? customUnitPrice
                    : String(defaultClearancePrice)
                }
                onChange={(e) => setCustomUnitPrice(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 font-mono text-sm font-semibold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
              />
            </div>
          )}

          {/* Notes */}
          <div>
            <label
              htmlFor="closeout-notes-input"
              className="block text-sm font-semibold text-[#5F6368] mb-1.5"
            >
              Closeout Note (Optional)
            </label>
            <input
              id="closeout-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                disposition === "wastage_spoiled"
                  ? "e.g. End of day expired evening puffs"
                  : "e.g. 50% evening counter clearance"
              }
              className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
            />
          </div>

          {/* Live Impact Preview */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <div className="text-sm font-medium text-[#5F6368]">
                Remaining Stock
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#202124]">
                {remainingAfter} {matchedBaked?.unit ?? "pcs"}
              </div>
            </div>

            <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/50 p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#1E8E3E]">
                <IndianRupee className="h-4 w-4" />
                Cash Recovered
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#1E8E3E]">
                +₹{recoveredAmountInr.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="rounded-xl border border-[#FAD2CF] bg-[#FCE8E6]/50 p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#D93025]">
                <AlertTriangle className="h-4 w-4" />
                Net Cost Loss
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#D93025]">
                -₹{estimatedLossInr.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E8EAED]">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={qtyNum <= 0 || isBusy || submitting}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-2xs disabled:opacity-50 cursor-pointer ${
                disposition === "clearance_discount"
                  ? "bg-[#1E8E3E] hover:bg-[#187733]"
                  : "bg-[#D93025] hover:bg-[#B3261E]"
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Recording Closeout...
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  Confirm Closeout
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
