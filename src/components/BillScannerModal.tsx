"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  BakeryDatabase,
  KhataPaymentMode,
  ScannedBillDocType,
  ScannedBillExtraction,
  ScannedBillLineItem,
  ScannedItemInventoryCategory,
  UserRole,
} from "@/types/bakery";

export interface BillCommitPayload {
  documentType: ScannedBillDocType;
  partyOrBillerName: string;
  billDate: string;
  items: ScannedBillLineItem[];
  totalAmountInr: number;
  markAsPaid: boolean;
  paymentMode: KhataPaymentMode;
  confidenceNotes: string;
}

interface BillScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  db: BakeryDatabase | null;
  role: UserRole;
  isBusy: boolean;
  defaultDocType?: ScannedBillDocType;
  onApproveAndPost: (payload: BillCommitPayload) => Promise<boolean>;
}

interface EditableBillItem extends ScannedBillLineItem {
  rowId: string;
}

const DESTINATION_OPTIONS: {
  value: ScannedBillDocType;
  label: string;
  description: string;
}[] = [
  {
    value: "supplier_challan",
    label: "Restock Raw Materials & Log Supplier Payable",
    description:
      "Increments raw material stock (or adds new items), updates supplier payable, and logs Khata.",
  },
  {
    value: "utility_bill",
    label: "Log Utility Bill",
    description:
      "Adds or updates BESCOM, BWSSB, rent, gas, or utility bill (Pending or Paid).",
  },
  {
    value: "expense_slip",
    label: "Record Khata Expense",
    description: "Logs an immediate outgoing bakery expense directly to Khata.",
  },
];

function makeRowId(): string {
  return `scan_row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function BillScannerModal({
  isOpen,
  onClose,
  db,
  role,
  isBusy,
  defaultDocType,
  onApproveAndPost,
}: BillScannerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const partyListId = useId();
  const itemListId = useId();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanModel, setScanModel] = useState<string | null>(null);
  const [scanLatencyMs, setScanLatencyMs] = useState<number | null>(null);

  // Editable Extracted Review Card state
  const [hasExtracted, setHasExtracted] = useState(false);
  const [documentType, setDocumentType] = useState<ScannedBillDocType>(
    defaultDocType ?? "supplier_challan"
  );
  const [partyOrBillerName, setPartyOrBillerName] = useState("");
  const [billDate, setBillDate] = useState("");
  const [items, setItems] = useState<EditableBillItem[]>([]);
  const [totalAmountInr, setTotalAmountInr] = useState<number>(0);
  const [confidenceNotes, setConfidenceNotes] = useState("");
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [paymentMode, setPaymentMode] = useState<KhataPaymentMode>(
    defaultDocType === "utility_bill"
      ? "UPI"
      : defaultDocType === "expense_slip"
      ? "Cash"
      : "Credit"
  );
  const [commitError, setCommitError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const knownParties = useMemo(() => {
    const names = new Set<string>();
    for (const s of db?.suppliers ?? []) names.add(s.name);
    for (const b of db?.utility_bills ?? []) names.add(b.name);
    return Array.from(names);
  }, [db?.suppliers, db?.utility_bills]);

  const knownInventoryItems = useMemo(() => {
    const names = new Set<string>();
    for (const r of db?.raw_materials ?? []) names.add(r.name);
    for (const p of db?.baked_products ?? []) names.add(p.name);
    return Array.from(names);
  }, [db?.raw_materials, db?.baked_products]);

  const itemsSum = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0),
    [items]
  );

  if (!isOpen) return null;

  const resetScannerState = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setSelectedFileName("");
    setIsScanning(false);
    setScanError(null);
    setScanModel(null);
    setScanLatencyMs(null);
    setHasExtracted(false);
    setPartyOrBillerName("");
    setBillDate("");
    setItems([]);
    setTotalAmountInr(0);
    setConfidenceNotes("");
    setMarkAsPaid(false);
    setCommitError(null);
  };

  const applyExtraction = (ext: ScannedBillExtraction) => {
    setDocumentType(ext.documentType);
    setPartyOrBillerName(ext.partyOrBillerName);
    setBillDate(ext.billDate);
    setItems(
      ext.items.map((item) => ({
        ...item,
        rowId: makeRowId(),
      }))
    );
    setTotalAmountInr(ext.totalAmountInr);
    setConfidenceNotes(ext.confidenceNotes);
    setMarkAsPaid(false);
    setPaymentMode(
      ext.documentType === "supplier_challan"
        ? "Credit"
        : ext.documentType === "utility_bill"
        ? "UPI"
        : "Cash"
    );
    setHasExtracted(true);
    setCommitError(null);
  };

  const handleImageSelected = async (file: File | null | undefined) => {
    if (!file) return;

    const lowerType = file.type.toLowerCase();
    if (
      lowerType &&
      !["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(lowerType)
    ) {
      setScanError("Unsupported file format. Please choose a JPEG, PNG, or WebP image.");
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl(nextUrl);
    setSelectedFileName(file.name || "captured-bill.jpg");
    setScanError(null);
    setCommitError(null);
    setIsScanning(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/scan-bill", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        latency_ms?: number;
        model?: string;
        extracted?: ScannedBillExtraction;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.extracted) {
        setScanError(
          data.error ?? "Unable to extract details from the uploaded image."
        );
        return;
      }

      setScanModel(data.model ?? null);
      setScanLatencyMs(data.latency_ms ?? null);
      applyExtraction(data.extracted);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Network error while scanning bill image."
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleDestinationChange = (nextType: ScannedBillDocType) => {
    setDocumentType(nextType);
    if (nextType === "supplier_challan") {
      setPaymentMode("Credit");
    } else if (nextType === "utility_bill") {
      setPaymentMode("UPI");
    } else {
      setPaymentMode("Cash");
    }
  };

  const handleItemChange = (
    rowId: string,
    patch: Partial<EditableBillItem>,
    recalculateLine = false
  ) => {
    setItems((prev) => {
      const next = prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const updated = { ...row, ...patch };
        if (recalculateLine) {
          updated.lineTotal = Math.round(
            (Number(updated.quantity) || 0) * (Number(updated.unitPrice) || 0)
          );
        }
        return updated;
      });
      if (recalculateLine || "lineTotal" in patch) {
        const nextSum = next.reduce(
          (sum, r) => sum + (Number(r.lineTotal) || 0),
          0
        );
        if (nextSum > 0) {
          setTotalAmountInr(Math.round(nextSum));
        }
      }
      return next;
    });
  };

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        rowId: makeRowId(),
        name: "",
        quantity: 1,
        unit: documentType === "supplier_challan" ? "kg" : "unit",
        unitPrice: 0,
        lineTotal: 0,
        inventoryCategory:
          documentType === "supplier_challan" ? "raw_material" : "non_inventory",
      },
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    setItems((prev) => {
      const next = prev.filter((r) => r.rowId !== rowId);
      const nextSum = next.reduce((sum, r) => sum + (Number(r.lineTotal) || 0), 0);
      if (next.length > 0 && nextSum > 0) {
        setTotalAmountInr(Math.round(nextSum));
      }
      return next;
    });
  };

  const handleSubmitApproval = async () => {
    setCommitError(null);
    const trimmedParty = partyOrBillerName.trim();
    if (!trimmedParty) {
      setCommitError("Please enter a supplier, biller, or payee name.");
      return;
    }
    if (!Number.isFinite(totalAmountInr) || totalAmountInr <= 0) {
      setCommitError("Total amount must be greater than ₹0.");
      return;
    }

    const cleanedItems: ScannedBillLineItem[] = items
      .filter((item) => item.name.trim() !== "" && item.quantity > 0)
      .map((item) => ({
        name: item.name.trim(),
        quantity: Number(item.quantity),
        unit: item.unit.trim() || "unit",
        unitPrice: Number(item.unitPrice) || 0,
        lineTotal: Math.round(
          Number(item.lineTotal) || item.quantity * (Number(item.unitPrice) || 0)
        ),
        inventoryCategory: item.inventoryCategory,
      }));

    const ok = await onApproveAndPost({
      documentType,
      partyOrBillerName: trimmedParty,
      billDate: billDate.trim() || new Date().toISOString().slice(0, 10),
      items: cleanedItems,
      totalAmountInr: Math.round(totalAmountInr),
      markAsPaid,
      paymentMode,
      confidenceNotes: confidenceNotes.trim(),
    });

    if (ok) {
      resetScannerState();
      onClose();
    } else {
      setCommitError(
        "Failed to post scanned bill to Firestore. Review fields and retry."
      );
    }
  };

  const selectedDestinationMeta =
    DESTINATION_OPTIONS.find((opt) => opt.value === documentType) ??
    DESTINATION_OPTIONS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Multimodal Bill and Slip Scanner"
    >
      <div className="my-auto flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] border border-[#D2E3FC]">
              <ScanLine className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#202124]">
                  Multimodal Bill &amp; Slip Scanner
                </h3>
                <span className="rounded-full bg-[#F1F3F4] px-2.5 py-0.5 text-sm font-medium text-[#5F6368]">
                  Gemini Vision
                </span>
              </div>
              <p className="text-sm text-[#5F6368]">
                Upload a supplier challan, utility bill, or expense slip for instant OCR review &amp; posting
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bill Scanner"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body (strictly zero horizontal overflow) */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Hidden file inputs: Desktop upload + Mobile rear camera */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void handleImageSelected(file);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void handleImageSelected(file);
            }}
          />

          {/* Capture / Upload Dropzone + Instant Image Preview */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-start">
            <div className={previewUrl ? "md:col-span-5" : "md:col-span-12"}>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleImageSelected(file);
                }}
                className={`rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
                  isDragging
                    ? "border-[#1A73E8] bg-[#E8F0FE]/60"
                    : "border-[#DADCE0] bg-[#F8F9FA]"
                }`}
              >
                {previewUrl ? (
                  <div className="space-y-3">
                    <div className="relative overflow-hidden rounded-xl border border-[#E8EAED] bg-[#FFFFFF]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Scanned bill preview"
                        className="mx-auto max-h-64 w-full object-contain bg-[#F8F9FA]"
                      />
                      {isScanning && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FFFFFF]/85 backdrop-blur-2xs px-3">
                          <Loader2 className="h-6 w-6 animate-spin text-[#1A73E8]" />
                          <span className="text-sm font-semibold text-[#1A73E8]">
                            Extracting line items with Gemini...
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#5F6368]">
                      <span className="truncate min-w-0 flex-1 font-medium text-[#202124]">
                        {selectedFileName}
                      </span>
                      {scanLatencyMs && (
                        <span className="font-mono text-sm text-[#1E8E3E]">
                          {scanLatencyMs} ms · {scanModel ?? "gemini"}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={isScanning || isBusy}
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#202124] hover:bg-[#F1F3F4] disabled:opacity-50 cursor-pointer"
                      >
                        <Camera className="h-4 w-4 text-[#1A73E8]" />
                        Retake Photo
                      </button>
                      <button
                        type="button"
                        disabled={isScanning || isBusy}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#202124] hover:bg-[#F1F3F4] disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4 text-[#5F6368]" />
                        Choose Another
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 px-2 space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#1A73E8]">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#202124]">
                        Drop a supplier challan, BESCOM/BWSSB bill, or handwritten slip
                      </p>
                      <p className="mt-1 text-sm text-[#5F6368]">
                        Supports JPEG, PNG, or WebP · Multilingual OCR (English, Kannada, Hindi, Tamil, Telugu)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                        Take Photo (Camera)
                      </button>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#1A73E8] hover:bg-[#E8F0FE]/60 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-4 w-4" />
                        Upload Image File
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {scanError && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-2.5 text-sm text-[#D93025]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}
            </div>

            {/* Extracted Bill Review Card (Human-in-the-loop Owner Approval) */}
            {previewUrl && (
              <div className="md:col-span-7 space-y-3">
                {isScanning ? (
                  <div className="rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] p-6 text-center">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#1A73E8]" />
                    <p className="mt-2 text-sm font-semibold text-[#202124]">
                      Reading bill header, line items &amp; totals...
                    </p>
                    <p className="mt-1 text-sm text-[#5F6368]">
                      Nothing is written to Cloud Firestore until you review and approve below.
                    </p>
                  </div>
                ) : hasExtracted ? (
                  <div className="rounded-2xl border border-[#D2E3FC] bg-[#FFFFFF] p-4 shadow-2xs space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EAED] pb-2.5">
                      <div>
                        <h4 className="text-sm font-semibold text-[#202124]">
                          Extracted Bill Review Card
                        </h4>
                        <p className="text-sm text-[#5F6368]">
                          Verify or edit extracted fields before posting to Firestore
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-3 py-0.5 text-sm font-semibold text-[#1A73E8]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {role} Review
                      </span>
                    </div>

                    {/* Confidence Warning Notes */}
                    {confidenceNotes && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#FAD29C] bg-[#FEF7E0] px-3.5 py-2.5 text-sm text-[#8C5000]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E37400]" />
                        <div>
                          <span className="font-semibold">OCR Confidence Note: </span>
                          {confidenceNotes}
                        </div>
                      </div>
                    )}

                    {/* Destination Selector */}
                    <div>
                      <label className="block text-sm font-semibold text-[#5F6368] mb-1.5">
                        Posting Destination
                      </label>
                      <select
                        value={documentType}
                        onChange={(e) =>
                          handleDestinationChange(
                            e.target.value as ScannedBillDocType
                          )
                        }
                        className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                      >
                        {DESTINATION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-sm text-[#5F6368]">
                        {selectedDestinationMeta.description}
                      </p>
                    </div>

                    {/* Party & Date */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-[#5F6368] mb-1">
                          Supplier / Biller / Payee
                        </label>
                        <input
                          type="text"
                          list={partyListId}
                          value={partyOrBillerName}
                          onChange={(e) => setPartyOrBillerName(e.target.value)}
                          placeholder="e.g. Sri Lakshmi Traders or BESCOM"
                          className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                        />
                        <datalist id={partyListId}>
                          {knownParties.map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[#5F6368] mb-1">
                          Bill / Due Date
                        </label>
                        <input
                          type="text"
                          value={billDate}
                          onChange={(e) => setBillDate(e.target.value)}
                          placeholder="YYYY-MM-DD"
                          className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Payment / Utility Status Controls */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {documentType === "utility_bill" && (
                        <div>
                          <label className="block text-sm font-medium text-[#5F6368] mb-1">
                            Utility Bill Status
                          </label>
                          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-1">
                            <button
                              type="button"
                              onClick={() => setMarkAsPaid(false)}
                              className={`min-h-10 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                                !markAsPaid
                                  ? "bg-[#FFFFFF] text-[#D93025] shadow-2xs ring-1 ring-[#FAD2CF]"
                                  : "text-[#5F6368]"
                              }`}
                            >
                              Pending / Due
                            </button>
                            <button
                              type="button"
                              onClick={() => setMarkAsPaid(true)}
                              className={`min-h-10 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                                markAsPaid
                                  ? "bg-[#FFFFFF] text-[#1E8E3E] shadow-2xs ring-1 ring-[#CEEAD6]"
                                  : "text-[#5F6368]"
                              }`}
                            >
                              Paid Now
                            </button>
                          </div>
                        </div>
                      )}

                      {(documentType === "supplier_challan" ||
                        documentType === "expense_slip" ||
                        (documentType === "utility_bill" && markAsPaid)) && (
                        <div>
                          <label className="block text-sm font-medium text-[#5F6368] mb-1">
                            Khata Payment Mode
                          </label>
                          <select
                            value={paymentMode}
                            onChange={(e) =>
                              setPaymentMode(e.target.value as KhataPaymentMode)
                            }
                            className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                          >
                            {documentType === "supplier_challan" && (
                              <option value="Credit">
                                Credit (Add to Supplier Payable)
                              </option>
                            )}
                            <option value="UPI">UPI</option>
                            <option value="Cash">Cash</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Editable Line Items */}
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#5F6368]">
                          Extracted Line Items ({items.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleAddRow}
                          className="inline-flex min-h-10 items-center gap-1 rounded-full bg-[#E8F0FE] px-3.5 py-1.5 text-sm font-semibold text-[#1A73E8] hover:bg-[#D2E3FC] cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                          Add Item
                        </button>
                      </div>

                      <datalist id={itemListId}>
                        {knownInventoryItems.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>

                      {items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-3 text-center text-sm text-[#5F6368]">
                          No itemized lines detected — total amount will be posted using party/biller name.
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                          {items.map((row) => (
                            <div
                              key={row.rowId}
                              className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA]/70 p-3 space-y-2.5"
                            >
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                                <div className="sm:col-span-6">
                                  <label className="block text-sm text-[#5F6368]">
                                    Item / Description
                                  </label>
                                  <input
                                    type="text"
                                    list={itemListId}
                                    value={row.name}
                                    onChange={(e) =>
                                      handleItemChange(row.rowId, {
                                        name: e.target.value,
                                      })
                                    }
                                    placeholder="Item name"
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  />
                                </div>

                                <div className="sm:col-span-5">
                                  <label className="block text-sm text-[#5F6368]">
                                    Category
                                  </label>
                                  <select
                                    value={row.inventoryCategory}
                                    onChange={(e) =>
                                      handleItemChange(row.rowId, {
                                        inventoryCategory: e.target
                                          .value as ScannedItemInventoryCategory,
                                      })
                                    }
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  >
                                    <option value="raw_material">
                                      Raw Material
                                    </option>
                                    <option value="baked_product">
                                      Baked Product
                                    </option>
                                    <option value="non_inventory">
                                      Non-Inventory
                                    </option>
                                  </select>
                                </div>

                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveRow(row.rowId)}
                                    aria-label="Remove item row"
                                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#D93025] cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <div>
                                  <label className="block text-sm text-[#5F6368]">
                                    Qty
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={row.quantity}
                                    onChange={(e) =>
                                      handleItemChange(
                                        row.rowId,
                                        {
                                          quantity: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        },
                                        true
                                      )
                                    }
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm font-mono text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm text-[#5F6368]">
                                    Unit
                                  </label>
                                  <input
                                    type="text"
                                    value={row.unit}
                                    onChange={(e) =>
                                      handleItemChange(row.rowId, {
                                        unit: e.target.value,
                                      })
                                    }
                                    placeholder="bag / tin / kg"
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm text-[#5F6368]">
                                    Rate (₹)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={row.unitPrice}
                                    onChange={(e) =>
                                      handleItemChange(
                                        row.rowId,
                                        {
                                          unitPrice: Math.max(
                                            0,
                                            Number(e.target.value)
                                          ),
                                        },
                                        true
                                      )
                                    }
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm font-mono text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm text-[#5F6368]">
                                    Line Total (₹)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={row.lineTotal}
                                    onChange={(e) =>
                                      handleItemChange(row.rowId, {
                                        lineTotal: Math.max(
                                          0,
                                          Number(e.target.value)
                                        ),
                                      })
                                    }
                                    className="mt-1 w-full min-h-10 rounded-lg border border-[#E8EAED] bg-[#FFFFFF] px-2.5 py-1.5 text-sm font-mono font-semibold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Grand Total */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2.5">
                      <div>
                        <div className="text-sm font-semibold text-[#202124]">
                          Grand Total to Post (₹)
                        </div>
                        {itemsSum > 0 && itemsSum !== totalAmountInr && (
                          <button
                            type="button"
                            onClick={() =>
                              setTotalAmountInr(Math.round(itemsSum))
                            }
                            className="mt-0.5 inline-flex min-h-10 items-center text-sm font-medium text-[#1A73E8] hover:underline cursor-pointer"
                          >
                            Sync to items sum (₹
                            {Math.round(itemsSum).toLocaleString("en-IN")})
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={totalAmountInr}
                        onChange={(e) =>
                          setTotalAmountInr(
                            Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-36 min-h-11 rounded-xl border border-[#D2E3FC] bg-[#FFFFFF] px-3 py-2 text-right font-mono text-base font-bold text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                      />
                    </div>

                    {commitError && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-2.5 text-sm text-[#D93025]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{commitError}</span>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <div className="text-sm text-[#5F6368]">
            {hasExtracted ? (
              <span>
                Posting is atomic in Cloud Firestore and supports{" "}
                <strong className="text-[#202124]">Undo Last Action</strong>.
              </span>
            ) : (
              <span>
                API key stays server-side (`POST /api/scan-bill`).
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={isScanning || isBusy}
              onClick={onClose}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
            >
              Cancel
            </button>
            {hasExtracted && (
              <button
                type="button"
                disabled={isScanning || isBusy}
                onClick={() => void handleSubmitApproval()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#187734] disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Approve &amp; Post to Firestore
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
