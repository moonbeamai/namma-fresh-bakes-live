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
    <section className="flex flex-col gap-4 rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-4 sm:p-5 shadow-2xs min-w-0">
      {/* Header + Undo Last Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#202124]">
            Live Agent Action Feed
          </h2>
          <p className="mt-0.5 text-sm text-[#5F6368]">
            Real-time tool execution log &amp; spoken read-back confirmations
          </p>
        </div>

        <button
          type="button"
          onClick={onUndoLastAction}
          disabled={isBusy || !canUndo}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-1.5 text-sm font-medium text-[#202124] transition-colors hover:bg-[#FCE8E6] hover:text-[#D93025] hover:border-[#FAD2CF] disabled:opacity-45 disabled:hover:bg-[#F8F9FA] disabled:hover:text-[#202124] cursor-pointer"
        >
          <Undo2 className="h-4 w-4 shrink-0" />
          Undo Last Action
        </button>
      </div>

      {/* Pending Spoken Read-Back Confirmation Card */}
      {pendingReadback && (
        <div className="rounded-2xl border-2 border-[#F9AB00] bg-[#FEF7E0]/70 p-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F9AB00]/20 text-[#E37400]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="text-sm font-semibold uppercase tracking-wider text-[#E37400]">
                  Spoken Read-Back Confirmation
                </span>
                <h3 className="text-sm font-semibold text-[#202124] break-words">
                  {pendingReadback.buyer_name} · {pendingReadback.qty}{" "}
                  {pendingReadback.unit} {pendingReadback.item_name}
                </h3>
              </div>
            </div>
            <span className="rounded-full bg-[#FFFFFF] px-3 py-1 font-mono text-sm font-semibold text-[#202124] ring-1 ring-[#FAD29C]">
              ₹{pendingReadback.amount_inr.toLocaleString("en-IN")}
            </span>
          </div>

          <p className="mt-2.5 rounded-xl bg-[#FFFFFF]/90 px-3 py-2 text-sm leading-relaxed text-[#202124] ring-1 ring-[#FAD29C]/70 break-words">
            “{pendingReadback.spoken_prompt}”
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-[#5F6368]">
              Projected balance: ₹
              {pendingReadback.projected_balance_inr.toLocaleString("en-IN")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onCancelReadback}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#FAD2CF] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#D93025] hover:bg-[#FCE8E6] disabled:opacity-50 cursor-pointer"
              >
                <XCircle className="h-4 w-4 shrink-0" />
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onConfirmReadback}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#187734] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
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
            <p className="mt-1 max-w-xs text-sm text-[#5F6368]">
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
                className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA]/70 p-3.5 transition-colors hover:bg-[#FFFFFF] min-w-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`}
                    />
                    <span className="text-sm font-semibold text-[#202124] break-words">
                      {item.title}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.latency_ms !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFFFF] px-2 py-0.5 font-mono text-sm text-[#5F6368] ring-1 ring-[#E8EAED]">
                        <Clock className="h-3 w-3" />
                        {item.latency_ms} ms
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${st.pill}`}
                    >
                      {st.label}
                    </span>
                  </div>
                </div>

                <p className="mt-1.5 pl-4 text-sm leading-relaxed text-[#5F6368] break-words">
                  {item.summary}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="rounded-md bg-[#FFFFFF] px-2 py-0.5 font-mono text-sm font-medium text-[#1A73E8] ring-1 ring-[#E8EAED] break-all">
                      {item.tool}
                    </span>
                    {item.meta &&
                      Object.entries(item.meta).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 rounded-md bg-[#FFFFFF] px-2 py-0.5 text-sm text-[#5F6368] ring-1 ring-[#E8EAED]"
                        >
                          {k === "alert" && (
                            <ShieldAlert className="h-3 w-3 text-[#D93025]" />
                          )}
                          <span className="font-medium text-[#202124]">
                            {k}:
                          </span>{" "}
                          {String(v)}
                        </span>
                      ))}
                  </div>
                  <span className="font-mono text-sm text-[#5F6368]">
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
