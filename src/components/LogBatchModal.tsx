"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Flame,
  IndianRupee,
  Loader2,
  PackageMinus,
  Sparkles,
  X,
} from "lucide-react";
import {
  BAKERY_PRODUCT_RECIPES,
  calculateBatchIngredients,
  roundQty3,
} from "@/lib/bakeryRecipes";
import type { BakeryDatabase } from "@/types/bakery";

interface LogBatchModalProps {
  db: BakeryDatabase | null;
  isBusy: boolean;
  onClose: () => void;
  onConfirmBatch: (input: {
    itemName: string;
    quantityProduced: number;
    notes?: string;
  }) => Promise<boolean>;
}

const PRESET_QTYS = [50, 100, 150, 200];

export function LogBatchModal({
  db,
  isBusy,
  onClose,
  onConfirmBatch,
}: LogBatchModalProps) {
  const productOptions = useMemo(() => {
    const names = new Set<string>();
    for (const r of BAKERY_PRODUCT_RECIPES) {
      names.add(r.productName);
    }
    for (const b of db?.baked_products ?? []) {
      names.add(b.name);
    }
    return Array.from(names);
  }, [db]);

  const [selectedItem, setSelectedItem] = useState<string>(
    productOptions[0] ?? "Buns"
  );
  const [quantityInput, setQuantityInput] = useState<string>("100");
  const [notes, setNotes] = useState<string>("Morning Oven Batch");
  const [submitting, setSubmitting] = useState(false);

  const qtyNum = Math.max(0, Number(quantityInput) || 0);
  const rawMaterials = useMemo(() => db?.raw_materials ?? [], [db]);

  const bom = useMemo(
    () => calculateBatchIngredients(selectedItem, qtyNum, rawMaterials),
    [selectedItem, qtyNum, rawMaterials]
  );

  const matchedBaked = useMemo(
    () =>
      (db?.baked_products ?? []).find(
        (b) => b.name.toLowerCase() === selectedItem.toLowerCase()
      ),
    [db, selectedItem]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0 || isBusy || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirmBatch({
        itemName: selectedItem,
        quantityProduced: qtyNum,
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
      aria-labelledby="log-batch-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]">
              <ChefHat className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="log-batch-title"
                className="text-base font-semibold text-[#202124]"
              >
                Log Bake / Production Batch (Auto BOM Deduction)
              </h2>
              <p className="text-sm text-[#5F6368]">
                Adds finished stock and automatically deducts recipe raw materials in Cloud Firestore
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#E8EAED]/70 cursor-pointer"
            aria-label="Close Log Batch modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Product & Quantity Inputs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="batch-product-select"
                className="block text-sm font-semibold text-[#5F6368] mb-1.5"
              >
                Baked Product
              </label>
              <select
                id="batch-product-select"
                value={selectedItem}
                onChange={(e) => setSelectedItem(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none"
              >
                {productOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="mt-1.5 text-sm text-[#5F6368]">
                Current stock:{" "}
                <span className="font-mono font-semibold text-[#202124]">
                  {matchedBaked
                    ? `${matchedBaked.qty_in_stock} ${matchedBaked.unit}`
                    : "0 pcs (will create item)"}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="batch-qty-input"
                className="block text-sm font-semibold text-[#5F6368] mb-1.5"
              >
                Quantity Baked ({matchedBaked?.unit ?? "pcs"})
              </label>
              <input
                id="batch-qty-input"
                type="number"
                min={1}
                step={1}
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 font-mono text-sm font-semibold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                placeholder="e.g. 100"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {PRESET_QTYS.map((preset) => (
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
                    +{preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="batch-notes-input"
              className="block text-sm font-semibold text-[#5F6368] mb-1.5"
            >
              Batch Note (Optional)
            </label>
            <input
              id="batch-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. 4:30 AM Morning Oven Batch"
              className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
            />
          </div>

          {/* Cost Summary Strip */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#5F6368]">
                <Flame className="h-4 w-4 text-[#1A73E8] shrink-0" />
                Baked Output
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#1E8E3E]">
                +{qtyNum} {matchedBaked?.unit ?? "pcs"} {selectedItem}
              </div>
            </div>

            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#5F6368]">
                <IndianRupee className="h-4 w-4 text-[#1A73E8] shrink-0" />
                Est. Raw Cost
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#202124]">
                ₹{bom.totalEstimatedCostInr.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#5F6368]">
                <Sparkles className="h-4 w-4 text-[#1A73E8] shrink-0" />
                Unit Cost / Piece
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#202124]">
                ₹{bom.estimatedUnitCostInr.toFixed(2)} / {matchedBaked?.unit ?? "pc"}
              </div>
            </div>
          </div>

          {/* Live Recipe BOM Preview */}
          <div className="rounded-xl border border-[#E8EAED] bg-[#FFFFFF] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <PackageMinus className="h-4 w-4 text-[#1A73E8] shrink-0" />
                <span className="text-sm font-semibold text-[#202124]">
                  Recipe BOM Auto-Deduction Preview
                </span>
              </div>
              <span className="text-sm text-[#5F6368]">
                {bom.deductedLines.length} stocked ingredient
                {bom.deductedLines.length === 1 ? "" : "s"} to deduct
              </span>
            </div>

            {bom.ingredients.length === 0 ? (
              <div className="p-4 text-sm text-[#5F6368]">
                No predefined BOM recipe found for &ldquo;{selectedItem}&rdquo;. Confirming will add finished stock without raw material deductions.
              </div>
            ) : (
              <div className="divide-y divide-[#E8EAED]">
                {bom.ingredients.map((line) => {
                  const isDeduct = line.status === "deduct";
                  const isShortfall = line.status === "shortfall";
                  const remaining = Math.max(
                    0,
                    roundQty3(line.availableStockQty - line.deductedStockQty)
                  );
                  return (
                    <div
                      key={line.ingredientName}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#202124]">
                            {line.matchedRawItemName ?? line.ingredientName}
                          </span>
                          {line.optional && (
                            <span className="rounded-full bg-[#F1F3F4] px-2 py-0.5 text-sm font-medium text-[#5F6368]">
                              Optional
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm text-[#5F6368]">
                          Recipe need:{" "}
                          <span className="font-mono font-medium text-[#202124]">
                            {line.requiredRecipeQty} {line.recipeUnit}
                          </span>
                          {line.stockUnit && (
                            <>
                              {" "}
                              (
                              <span className="font-mono">
                                -{line.deductedStockQty} {line.stockUnit}
                              </span>{" "}
                              from{" "}
                              <span className="font-mono">
                                {line.availableStockQty} {line.stockUnit}
                              </span>{" "}
                              →{" "}
                              <span className="font-mono font-semibold text-[#202124]">
                                {remaining} {line.stockUnit}
                              </span>
                              )
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        {isDeduct ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-semibold text-[#1E8E3E]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Deduct {line.deductedStockQty} {line.stockUnit}
                          </span>
                        ) : isShortfall ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-sm font-semibold text-[#D93025]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Shortfall · Clamped 0
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-sm font-medium text-[#B06000]">
                            Not in stock · Skipped
                          </span>
                        )}
                        {line.estimatedCostInr > 0 && (
                          <span className="font-mono text-sm text-[#5F6368]">
                            ~₹{line.estimatedCostInr.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Warnings */}
          {bom.warnings.length > 0 && (
            <div className="rounded-xl border border-[#FAD29C] bg-[#FEF7E0]/70 px-3.5 py-3 text-sm text-[#8C4A00] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#E37400]" />
                Recipe Notes &amp; Inventory Warnings
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {bom.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer Buttons */}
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
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Logging Batch...
                </>
              ) : (
                <>
                  <ChefHat className="h-4 w-4" />
                  Confirm &amp; Deduct Raw Materials
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
