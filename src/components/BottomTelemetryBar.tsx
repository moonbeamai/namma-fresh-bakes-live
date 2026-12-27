"use client";

import { Activity, Cpu, IndianRupee } from "lucide-react";

interface BottomTelemetryBarProps {
  latencyMs: number | null;
  activeModel: string;
  turnCostInr: string;
  turnCount: number;
}

export function BottomTelemetryBar({
  latencyMs,
  activeModel,
  turnCostInr,
  turnCount,
}: BottomTelemetryBarProps) {
  return (
    <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8EAED] bg-[#FFFFFF]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2 sm:px-6 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#1E8E3E]" />
            <Activity className="h-4 w-4 text-[#5F6368]" />
            <span className="text-[#5F6368]">Latency:</span>
            <span className="font-mono font-semibold text-[#202124]">
              {latencyMs !== null ? `${latencyMs} ms` : "— ms"}
            </span>
          </div>

          <div className="hidden h-3.5 w-px bg-[#E8EAED] sm:block" />

          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="h-4 w-4 shrink-0 text-[#1A73E8]" />
            <span className="text-[#5F6368]">Model:</span>
            <span className="inline-flex items-center rounded-md bg-[#E8F0FE] px-2 py-0.5 font-mono text-sm font-medium text-[#1A73E8] truncate max-w-[180px] sm:max-w-none">
              {activeModel}
            </span>
          </div>

          <div className="hidden h-3.5 w-px bg-[#E8EAED] sm:block" />

          <div className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-[#1E8E3E]" />
            <span className="text-[#5F6368]">Turn Cost:</span>
            <span className="font-mono font-semibold text-[#202124]">
              {turnCostInr}
            </span>
            <span className="hidden md:inline text-sm text-[#5F6368]">
              (usage_metadata ready)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm text-[#5F6368]">
          <span>Turns:</span>
          <span className="font-mono font-medium text-[#202124]">
            {turnCount}
          </span>
        </div>
      </div>
    </footer>
  );
}
