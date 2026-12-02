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
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 text-xs">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#1E8E3E]" />
            <Activity className="h-3.5 w-3.5 text-[#5F6368]" />
            <span className="text-[#5F6368]">Live Response Latency:</span>
            <span className="font-mono font-semibold text-[#202124]">
              {latencyMs !== null ? `${latencyMs} ms` : "— ms"}
            </span>
          </div>

          <div className="hidden h-3.5 w-px bg-[#E8EAED] sm:block" />

          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-[#1A73E8]" />
            <span className="text-[#5F6368]">Active Model:</span>
            <span className="inline-flex items-center rounded-md bg-[#E8F0FE] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1A73E8]">
              {activeModel}
            </span>
          </div>

          <div className="hidden h-3.5 w-px bg-[#E8EAED] sm:block" />

          <div className="flex items-center gap-2">
            <IndianRupee className="h-3.5 w-3.5 text-[#1E8E3E]" />
            <span className="text-[#5F6368]">Live Turn Cost:</span>
            <span className="font-mono font-semibold text-[#202124]">
              {turnCostInr}
            </span>
            <span className="hidden md:inline text-[11px] text-[#5F6368]">
              (usage_metadata ready)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#5F6368]">
          <span>Executed Turns:</span>
          <span className="font-mono font-medium text-[#202124]">
            {turnCount}
          </span>
        </div>
      </div>
    </footer>
  );
}
