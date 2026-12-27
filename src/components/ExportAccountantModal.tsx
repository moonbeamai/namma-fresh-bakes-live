"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderDown,
  Package,
  Receipt,
  Users,
  X,
} from "lucide-react";
import {
  computeGstAndAccountantSummary,
  downloadAllAccountantCsvs,
  generateAllAccountantCsvFiles,
  triggerCsvDownload,
  type GeneratedCsvFile,
} from "@/lib/accountingExport";
import type { BakeryDatabase } from "@/types/bakery";

interface ExportAccountantModalProps {
  db: BakeryDatabase | null;
  onClose: () => void;
}

const EMPTY_DB: BakeryDatabase = {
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
};

function getFileIcon(id: GeneratedCsvFile["id"]) {
  switch (id) {
    case "gst_khata":
      return FileSpreadsheet;
    case "party_ledger":
      return Users;
    case "inventory":
      return Package;
    case "utility_bills":
      return Receipt;
    case "stock_movements":
      return ArrowLeftRight;
  }
}

export function ExportAccountantModal({
  db,
  onClose,
}: ExportAccountantModalProps) {
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);
  const [lastDownloadedId, setLastDownloadedId] = useState<string | null>(null);

  const safeDb = db ?? EMPTY_DB;

  const summary = useMemo(
    () => computeGstAndAccountantSummary(safeDb),
    [safeDb]
  );

  const csvFiles = useMemo(
    () => generateAllAccountantCsvFiles(safeDb),
    [safeDb]
  );

  const flashNotice = (label: string, id: string) => {
    setDownloadedNotice(label);
    setLastDownloadedId(id);
    setTimeout(() => {
      setDownloadedNotice((cur) => (cur === label ? null : cur));
      setLastDownloadedId((cur) => (cur === id ? null : cur));
    }, 2600);
  };

  const handleDownloadSingle = (file: GeneratedCsvFile) => {
    triggerCsvDownload(file.filename, file.csvContent);
    flashNotice(`Downloaded ${file.filename}`, file.id);
  };

  const handleDownloadAll = () => {
    const files = downloadAllAccountantCsvs(safeDb);
    flashNotice(
      `Queued all ${files.length} UTF-8 BOM CSVs for download`,
      "all"
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="GST and Accountant CSV Export"
    >
      <div className="my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] border border-[#D2E3FC]">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#202124]">
                  One-Click GST &amp; Accountant CSV Export
                </h3>
                <span className="rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-sm font-semibold text-[#1E8E3E]">
                  Excel UTF-8 BOM · RFC-4180
                </span>
              </div>
              <p className="text-sm text-[#5F6368]">
                IST Date: {summary.asOfDateIst} · HSN 1905 GST 2.0 split &amp; closing valuation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Accountant Export Modal"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Live Summary Counts */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <div className="text-sm font-medium text-[#5F6368]">
                Khata Entries
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#202124]">
                {summary.totalKhataEntries}
              </div>
              <div className="mt-0.5 text-sm text-[#5F6368]">
                {summary.committedEntryCount} committed
              </div>
            </div>

            <div className="rounded-xl border border-[#D2E3FC] bg-[#E8F0FE]/55 p-3">
              <div className="text-sm font-medium text-[#1A73E8]">
                Taxable Sales (5%)
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#202124]">
                ₹{summary.taxableOutwardSalesInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-0.5 text-sm text-[#5F6368]">
                0% Exempt: ₹{summary.exemptOutwardSalesInr.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/55 p-3">
              <div className="text-sm font-medium text-[#1E8E3E]">
                CGST + SGST (2.5%+2.5%)
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#1E8E3E]">
                ₹{summary.totalGstTaxInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-0.5 text-sm text-[#5F6368]">
                ₹{summary.totalCgstInr.toLocaleString("en-IN")} + ₹
                {summary.totalSgstInr.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="rounded-xl border border-[#FAD29C] bg-[#FEF7E0]/55 p-3">
              <div className="text-sm font-medium text-[#B06000]">
                Closing Stock Value
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#202124]">
                ₹{summary.closingInventoryValuationInr.toLocaleString("en-IN")}
              </div>
              <div className="mt-0.5 text-sm text-[#5F6368]">
                {summary.rawMaterialCount} raw · {summary.bakedProductCount} baked
              </div>
            </div>
          </div>

          {downloadedNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#CEEAD6] bg-[#E6F4EA] px-3.5 py-2.5 text-sm font-medium text-[#1E8E3E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{downloadedNotice}</span>
            </div>
          )}

          {/* Individual CSV Register Cards */}
          <div className="space-y-2.5">
            {csvFiles.map((file) => {
              const Icon = getFileIcon(file.id);
              const isJustDownloaded =
                lastDownloadedId === file.id || lastDownloadedId === "all";
              return (
                <div
                  key={file.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] p-3.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8F9FA] text-[#1A73E8] border border-[#E8EAED]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#202124]">
                          {file.title}
                        </span>
                        <span className="rounded-full bg-[#F1F3F4] px-2.5 py-0.5 font-mono text-sm text-[#5F6368]">
                          {file.rowCount} rows
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-[#5F6368]">
                        {file.subtitle}
                      </p>
                      <p className="mt-0.5 font-mono text-sm text-[#5F6368] break-all">
                        {file.filename}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(file)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer shrink-0 ${
                      isJustDownloaded
                        ? "border-[#CEEAD6] bg-[#E6F4EA] text-[#1E8E3E]"
                        : "border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC]/70"
                    }`}
                  >
                    {isJustDownloaded ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Downloaded
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        Download CSV
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <span className="text-sm text-[#5F6368]">
            Opens cleanly in Excel &amp; Tally/CA tools with ₹ and Kannada/Hindi UTF-8 BOM.
          </span>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleDownloadAll}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#1765CC] cursor-pointer"
            >
              <FolderDown className="h-4 w-4" />
              Download All {csvFiles.length} Accountant CSVs
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
