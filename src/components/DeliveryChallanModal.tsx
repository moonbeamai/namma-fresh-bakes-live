"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { validateDeliveryChallanItems } from "@/lib/bakeryRecipes";
import {
  buildDefaultChallanNumber,
  buildDeliveryChallanData,
} from "@/lib/deliveryChallan";
import { DEFAULT_BAKERY_UPI_ID } from "@/lib/creditReminders";
import { useIstNowMs } from "@/lib/useIstClock";
import type {
  BakeryDatabase,
  DeliveryChallanLineInput,
} from "@/types/bakery";

export interface DeliveryChallanModalTarget {
  partyName: string;
  phone?: string;
  dateIst: string;
  paymentStatus: "15-Day Credit" | "Paid" | "Pending Collection";
  items: DeliveryChallanLineInput[];
  challanNumber?: string;
  notes?: string;
  fromCommittedSale?: boolean;
  openedAt: number;
}

interface DeliveryChallanModalProps {
  target: DeliveryChallanModalTarget;
  db: BakeryDatabase | null;
  nowMs?: number;
  onClose: () => void;
}

export function DeliveryChallanModal({
  target,
  db,
  nowMs = 0,
  onClose,
}: DeliveryChallanModalProps) {
  const [phone, setPhone] = useState(target.phone ?? "");
  const [paymentStatus, setPaymentStatus] = useState<
    "15-Day Credit" | "Paid" | "Pending Collection"
  >(target.paymentStatus);
  const [challanNumber, setChallanNumber] = useState(
    target.challanNumber || buildDefaultChallanNumber(target.dateIst, 1)
  );
  const [lines, setLines] = useState<DeliveryChallanLineInput[]>(
    target.items.length > 0
      ? target.items
      : [{ itemName: "Buns", quantity: 20, unit: "pcs", unitRateInr: 15 }]
  );
  const [notes, setNotes] = useState(target.notes ?? "");
  const [copied, setCopied] = useState(false);

  const bakeryUpiId = db?.bakeryUpiId?.trim() || DEFAULT_BAKERY_UPI_ID;
  const istNowMs = useIstNowMs();
  const effectiveNowMs = nowMs > 0 ? nowMs : istNowMs;

  const challanValidation = useMemo(
    () =>
      validateDeliveryChallanItems(lines, db?.baked_products ?? [], {
        nowMs: effectiveNowMs,
        strictStockCheck: !target.fromCommittedSale,
      }),
    [db?.baked_products, effectiveNowMs, lines, target.fromCommittedSale]
  );

  const challan = useMemo(
    () =>
      buildDeliveryChallanData({
        partyName: target.partyName,
        phone,
        items: lines,
        dateIst: target.dateIst,
        challanNumber,
        bakeryUpiId,
        paymentStatus,
        notes,
      }),
    [
      target.partyName,
      target.dateIst,
      phone,
      lines,
      challanNumber,
      bakeryUpiId,
      paymentStatus,
      notes,
    ]
  );

  const updateLine = (
    idx: number,
    patch: Partial<DeliveryChallanLineInput>
  ) => {
    setLines((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const addLine = () => {
    const defaultItem = db?.baked_products?.[0];
    setLines((prev) => [
      ...prev,
      {
        itemName: defaultItem?.name ?? "Paneer Puff",
        quantity: 10,
        unit: defaultItem?.unit ?? "pcs",
        unitRateInr: defaultItem?.selling_price_inr ?? 25,
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(challan.whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-challan-title"
    >
      <div className="print-challan-root flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl">
        {/* Top Modal Chrome Header (hidden controls on print) */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]">
              <FileText className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="delivery-challan-title"
                className="text-base font-semibold text-[#202124]"
              >
                Digital Delivery Challan &amp; GST Invoice
              </h2>
              <p className="text-sm text-[#5F6368]">
                HSN 1905 tax split · Ready for A4/thermal print &amp; WhatsApp dispatch
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#E8EAED]/70 cursor-pointer"
            aria-label="Close Delivery Challan modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Printable Challan Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Official Challan Banner */}
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] p-4">
            <div className="min-w-0">
              <div className="text-base font-bold text-[#202124]">
                Namma Fresh Bakes
              </div>
              <div className="text-sm font-medium text-[#5F6368]">
                Wholesale Bakery &amp; Supply, Bengaluru
              </div>
              <div className="mt-1 font-mono text-sm text-[#5F6368] break-words">
                UPI: {challan.bakeryUpiId} · GSTIN / HSN: 1905
              </div>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <div className="inline-flex items-center rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3 py-0.5 font-mono text-sm font-semibold text-[#1A73E8]">
                {challan.challanNumber}
              </div>
              <div className="text-sm text-[#5F6368]">
                Date (IST):{" "}
                <span className="font-mono font-semibold text-[#202124]">
                  {challan.dateIst}
                </span>
              </div>
              <div>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                    paymentStatus === "Paid"
                      ? "bg-[#E6F4EA] text-[#1E8E3E]"
                      : paymentStatus === "Pending Collection"
                      ? "bg-[#FEF7E0] text-[#B06000]"
                      : "bg-[#E8F0FE] text-[#1A73E8]"
                  }`}
                >
                  {paymentStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Buyer Details & Editable Metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-[#E8EAED] bg-[#F8F9FA]/70 p-3.5">
            <div>
              <div className="text-sm font-semibold text-[#5F6368]">
                Buyer / Retailer
              </div>
              <div className="mt-1 text-sm font-semibold text-[#202124]">
                {challan.partyName}
              </div>
            </div>

            <div>
              <label
                htmlFor="challan-phone-input"
                className="block text-sm font-semibold text-[#5F6368]"
              >
                Buyer Phone (WhatsApp)
              </label>
              <input
                id="challan-phone-input"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98450 12345"
                className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-3 py-1.5 font-mono text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
              />
            </div>

            <div>
              <label
                htmlFor="challan-term-select"
                className="block text-sm font-semibold text-[#5F6368]"
              >
                Credit Term / Status
              </label>
              <select
                id="challan-term-select"
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(
                    e.target.value as
                      | "15-Day Credit"
                      | "Paid"
                      | "Pending Collection"
                  )
                }
                className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
              >
                <option value="15-Day Credit">15-Day Credit</option>
                <option value="Paid">Paid</option>
                <option value="Pending Collection">Pending Collection</option>
              </select>
            </div>
          </div>

          {/* Challan # Quick Edit (subtle no-print row) */}
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <label
                htmlFor="challan-number-input"
                className="text-sm font-medium text-[#5F6368] shrink-0"
              >
                Challan #:
              </label>
              <input
                id="challan-number-input"
                type="text"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
                className="min-h-10 min-w-0 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-3 py-1.5 font-mono text-sm font-semibold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={addLine}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#D2E3FC]/70 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Line Item
            </button>
          </div>

          {/* Expired Stock Block Banner */}
          {!challanValidation.valid && challanValidation.blockingReason && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-3 text-sm text-[#D93025] no-print">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">
                  Challan Creation Blocked · Expired Stock Excluded
                </div>
                <p className="mt-0.5 leading-relaxed">
                  {challanValidation.blockingReason} Remove or replace expired items with fresh sellable batches to enable printing or WhatsApp sharing.
                </p>
              </div>
            </div>
          )}

          {/* Itemized GST Table */}
          <div className="rounded-xl border border-[#E8EAED] overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8EAED] bg-[#F8F9FA] text-sm font-semibold text-[#5F6368]">
                  <th className="px-3 py-2.5">Item</th>
                  <th className="px-2 py-2.5">HSN</th>
                  <th className="px-2 py-2.5">Qty</th>
                  <th className="px-2 py-2.5">Rate (₹)</th>
                  <th className="px-2 py-2.5">GST %</th>
                  <th className="px-2 py-2.5 text-right">Taxable (₹)</th>
                  <th className="px-3 py-2.5 text-right">Total (₹)</th>
                  <th className="px-2 py-2.5 no-print" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED]">
                {lines.map((rawLine, idx) => {
                  const computed = challan.items[idx];
                  return (
                    <tr key={idx} className="bg-[#FFFFFF]">
                      <td className="px-3 py-2 min-w-[150px]">
                        <input
                          type="text"
                          value={rawLine.itemName}
                          onChange={(e) =>
                            updateLine(idx, { itemName: e.target.value })
                          }
                          aria-label={`Item ${idx + 1} name`}
                          className="w-full min-h-10 rounded border border-[#E8EAED] px-2.5 py-1.5 text-sm font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
                        />
                      </td>
                      <td className="px-2 py-2 font-mono text-sm text-[#5F6368]">
                        {computed?.hsnCode ?? "1905"}
                      </td>
                      <td className="px-2 py-2 w-28">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            value={rawLine.quantity}
                            onChange={(e) =>
                              updateLine(idx, {
                                quantity: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label={`Item ${idx + 1} quantity`}
                            className="w-16 min-h-10 rounded border border-[#E8EAED] px-2 py-1.5 font-mono text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
                          />
                          <span className="text-sm text-[#5F6368]">
                            {rawLine.unit}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2 w-24">
                        <input
                          type="number"
                          min={0}
                          value={rawLine.unitRateInr}
                          onChange={(e) =>
                            updateLine(idx, {
                              unitRateInr: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          aria-label={`Item ${idx + 1} rate`}
                          className="w-20 min-h-10 rounded border border-[#E8EAED] px-2 py-1.5 font-mono text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
                        />
                      </td>
                      <td className="px-2 py-2 font-mono text-sm text-[#5F6368]">
                        {computed ? `${computed.gstRatePct}%` : "5%"}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-sm text-[#202124]">
                        ₹{(computed?.taxableAmountInr ?? 0).toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-sm font-semibold text-[#202124]">
                        ₹{(computed?.lineTotalInr ?? 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-2 py-2 text-right no-print">
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          disabled={lines.length <= 1}
                          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded p-1.5 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#D93025] disabled:opacity-30 cursor-pointer"
                          aria-label={`Remove line ${idx + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tax Summary & Grand Total */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA]/70 p-3.5">
              <label
                htmlFor="challan-notes-input"
                className="block text-sm font-semibold text-[#5F6368]"
              >
                Dispatch Notes
              </label>
              <input
                id="challan-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivered fresh from morning oven batch"
                className="mt-1.5 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-3 py-1.5 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none print:border-none print:p-0"
              />
            </div>

            <div className="rounded-xl border border-[#D2E3FC] bg-[#E8F0FE]/35 p-3.5 space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-[#5F6368]">
                <span>Taxable Subtotal</span>
                <span className="font-mono font-medium text-[#202124]">
                  ₹{challan.taxableSubtotalInr.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5F6368]">
                <span>CGST (2.5%)</span>
                <span className="font-mono font-medium text-[#202124]">
                  ₹{challan.cgstTotalInr.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5F6368]">
                <span>SGST (2.5%)</span>
                <span className="font-mono font-medium text-[#202124]">
                  ₹{challan.sgstTotalInr.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#D2E3FC] pt-1.5 text-base font-bold text-[#202124]">
                <span>Grand Total</span>
                <span className="font-mono text-[#1A73E8]">
                  ₹{challan.grandTotalInr.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5 no-print">
          <button
            type="button"
            disabled={!challanValidation.valid}
            onClick={handleCopy}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#202124] hover:bg-[#F1F3F4] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#1E8E3E]" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[#5F6368]" />
                Copy Challan Text
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={!challanValidation.valid}
              onClick={handlePrint}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#1A73E8] hover:bg-[#E8F0FE] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>

            {challanValidation.valid ? (
              <a
                href={challan.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#187733]"
              >
                <MessageCircle className="h-4 w-4" />
                Send Challan on WhatsApp
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#D93025]/60 px-4 py-2 text-sm font-semibold text-white opacity-60 cursor-not-allowed"
              >
                <MessageCircle className="h-4 w-4" />
                Blocked · Expired Stock
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
