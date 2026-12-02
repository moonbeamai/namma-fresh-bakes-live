"use client";

import {
  Undo2,
  Volume2,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { ActionFeedItem, FeedStatus, PendingReadback } from "@/types/bakery";

interface ActionFeedColumnProps {
  feed: ActionFeedItem[];
  pendingReadback: PendingReadback | null;
  onConfirmReadback: () => void;
  onCancelReadback: () => void;
  onUndoLastAction: () => void;
  isBusy: boolean;
  canUndo: boolean;
}

function statusStyles(status: FeedStatus) {
  switch (status) {
    case "running":
      return {
        dot: "bg-[#1A73E8] animate-pulse",
        pill: "bg-[#E8F0FE] text-[#1A73E8]",
        label: "Running",
      };
    case "committed":
      return {
        dot: "bg-[#1E8E3E]",
        pill: "bg-[#E6F4EA] text-[#1E8E3E]",
        label: "Committed",
      };
    case "blocked":
      return {
        dot: "bg-[#D93025]",
        pill: "bg-[#FCE8E6] text-[#D93025]",
        label: "Blocked",
      };
    case "awaiting_confirmation":
      return {
        dot: "bg-[#E37400]",
        pill: "bg-[#FEF7E0] text-[#E37400]",
        label: "Awaiting Confirmation",
      };
  }
}

export function ActionFeedColumn({
  feed,
  pendingReadback,
  onConfirmReadback,
  onCancelReadback,
  onUndoLastAction,
  isBusy,
  canUndo,
}: ActionFeedColumnProps) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-5 shadow-2xs">
      {/* Header + Undo Last Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#202124]">
            Live Agent Action Feed
          </h2>
          <p className="mt-0.5 text-xs text-[#5F6368]">
            Real-time tool execution log &amp; spoken read-back confirmations
          </p>
        </div>

        <button
          type="button"
          onClick={onUndoLastAction}
          disabled={isBusy || !canUndo}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#F8F9FA] px-3 py-1.5 text-xs font-medium text-[#202124] transition-colors hover:bg-[#FCE8E6] hover:text-[#D93025] hover:border-[#FAD2CF] disabled:opacity-45 disabled:hover:bg-[#F8F9FA] disabled:hover:text-[#202124] cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
          Undo Last Action
        </button>
      </div>

      {/* Pending Spoken Read-Back Confirmation Card */}
      {pendingReadback && (
        <div className="rounded-2xl border-2 border-[#F9AB00] bg-[#FEF7E0]/70 p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F9AB00]/20 text-[#E37400]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E37400]">
                  Spoken Read-Back Confirmation
                </span>
                <h3 className="text-sm font-semibold text-[#202124]">
                  {pendingReadback.buyer_name} · {pendingReadback.qty}{" "}
                  {pendingReadback.unit} {pendingReadback.item_name}
                </h3>
              </div>
            </div>
            <span className="rounded-full bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#202124] ring-1 ring-[#FAD29C]">
              ₹{pendingReadback.amount_inr.toLocaleString("en-IN")}
            </span>
          </div>

          <p className="mt-2.5 rounded-xl bg-[#FFFFFF]/90 px-3 py-2 text-xs leading-relaxed text-[#202124] ring-1 ring-[#FAD29C]/70">
            “{pendingReadback.spoken_prompt}”
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#5F6368]">
              Projected balance: ₹
              {pendingReadback.projected_balance_inr.toLocaleString("en-IN")}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onCancelReadback}
                className="inline-flex items-center gap-1 rounded-full border border-[#FAD2CF] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#D93025] hover:bg-[#FCE8E6] disabled:opacity-50 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onConfirmReadback}
                className="inline-flex items-center gap-1 rounded-full bg-[#1E8E3E] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#187734] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm &amp; Commit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Timeline Feed */}
      <div className="flex flex-col gap-2.5 max-h-[540px] overflow-y-auto pr-0.5">
        {feed.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E8EAED] bg-[#F8F9FA] px-4 py-12 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#202124]">
              Ready for Dispatch &amp; Ledger Actions
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#5F6368]">
              Click any Command Simulator chip on the left to execute live
              server-side stock, credit, or utility checks.
            </p>
          </div>
        ) : (
          feed.map((item) => {
            const st = statusStyles(item.status);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA]/70 p-3.5 transition-colors hover:bg-[#FFFFFF]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`}
                    />
                    <span className="text-xs font-semibold text-[#202124]">
                      {item.title}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.latency_ms !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] text-[#5F6368] ring-1 ring-[#E8EAED]">
                        <Clock className="h-2.5 w-2.5" />
                        {item.latency_ms} ms
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.pill}`}
                    >
                      {st.label}
                    </span>
                  </div>
                </div>

                <p className="mt-1.5 pl-4 text-xs leading-relaxed text-[#5F6368]">
                  {item.summary}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1A73E8] ring-1 ring-[#E8EAED]">
                      {item.tool}
                    </span>
                    {item.meta &&
                      Object.entries(item.meta).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 rounded-md bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] text-[#5F6368] ring-1 ring-[#E8EAED]"
                        >
                          {k === "alert" && (
                            <ShieldAlert className="h-2.5 w-2.5 text-[#D93025]" />
                          )}
                          <span className="font-medium text-[#202124]">
                            {k}:
                          </span>{" "}
                          {String(v)}
                        </span>
                      ))}
                  </div>
                  <span className="font-mono text-[10px] text-[#5F6368]">
                    {item.timestamp}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
