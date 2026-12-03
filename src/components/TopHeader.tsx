"use client";

import {
  RotateCcw,
  Store,
  ShieldCheck,
  Headset,
  ScanLine,
  Activity,
  FileSpreadsheet,
  Sparkles,
} from "lucide-react";
import type { UserRole } from "@/types/bakery";

interface TopHeaderProps {
  role: UserRole;
  onRoleChange: (role: UserRole) => void;
  onResetDemo: () => void;
  onOpenScanner: () => void;
  onOpenDailyPulse: () => void;
  onOpenExport: () => void;
  onToggleDemoTour: () => void;
  demoTourActive: boolean;
  isResetting: boolean;
  pendingApprovalCount: number;
}

export function TopHeader({
  role,
  onRoleChange,
  onResetDemo,
  onOpenScanner,
  onOpenDailyPulse,
  onOpenExport,
  onToggleDemoTour,
  demoTourActive,
  isResetting,
  pendingApprovalCount,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E8EAED]">
      {/* 3px 4-colour Google gradient strip */}
      <div
        className="h-[3px] w-full"
        style={{
          background:
            "linear-gradient(90deg, #1A73E8 0%, #1A73E8 25%, #D93025 25%, #D93025 50%, #F9AB00 50%, #F9AB00 75%, #1E8E3E 75%, #1E8E3E 100%)",
        }}
      />

      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Mark */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8] border border-[#D2E3FC]">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[17px] font-semibold tracking-tight text-[#202124]">
                Namma Fresh Bakes
              </h1>
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#F1F3F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5F6368]">
                Bengaluru Ops
              </span>
            </div>
            <p className="text-xs text-[#5F6368]">
              Voice-First B2B Khata, Inventory &amp; Owner Exception Console
            </p>
          </div>
        </div>

        {/* Role Switcher & Reset Demo Data */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-full border border-[#E8EAED] bg-[#F8F9FA] p-1"
            role="group"
            aria-label="Active workspace role"
          >
            <button
              type="button"
              onClick={() => onRoleChange("Dispatch Staff")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                role === "Dispatch Staff"
                  ? "bg-[#FFFFFF] text-[#1A73E8] shadow-xs ring-1 ring-[#E8EAED]"
                  : "text-[#5F6368] hover:text-[#202124]"
              }`}
            >
              <Headset className="h-3.5 w-3.5" />
              Dispatch Staff
            </button>
            <button
              type="button"
              onClick={() => onRoleChange("Bakery Owner")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                role === "Bakery Owner"
                  ? "bg-[#FFFFFF] text-[#1A73E8] shadow-xs ring-1 ring-[#E8EAED]"
                  : "text-[#5F6368] hover:text-[#202124]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Bakery Owner
              {pendingApprovalCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D93025] px-1 text-[10px] font-semibold text-white">
                  {pendingApprovalCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleDemoTour}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              demoTourActive
                ? "border-[#1A73E8] bg-[#1A73E8] text-white shadow-2xs"
                : "border-[#FAD29C] bg-[#FEF7E0] text-[#B06000] hover:bg-[#FEEFC3]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Judge / Buyer Demo
          </button>

          <button
            type="button"
            onClick={onOpenDailyPulse}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-3.5 py-1.5 text-xs font-semibold text-[#1E8E3E] transition-colors hover:bg-[#CEEAD6]/70 cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5" />
            Daily Pulse
          </button>

          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-xs font-semibold text-[#1A73E8] transition-colors hover:bg-[#D2E3FC]/70 cursor-pointer"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Scan Bill / Slip
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-1.5 text-xs font-semibold text-[#202124] transition-colors hover:bg-[#F1F3F4] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#1A73E8]" />
            Export CSV / GST
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#202124] transition-colors hover:bg-[#F8F9FA] active:bg-[#F1F3F4] disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw
              className={`h-3.5 w-3.5 text-[#5F6368] ${
                isResetting ? "animate-spin" : ""
              }`}
            />
            {isResetting ? "Resetting..." : "Reset Demo Data"}
          </button>
        </div>
      </div>
    </header>
  );
}
