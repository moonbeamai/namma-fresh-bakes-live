"use client";

import {
  Mic,
  MicOff,
  AudioWaveform,
  Radio,
  Hand,
  Sparkles,
  Zap,
  Terminal,
  AlertTriangle,
  Loader2,
  Volume2,
  Power,
} from "lucide-react";
import type { LiveConnectionState } from "@/lib/liveVoiceClient";
import type { MicMode, PromptCardType, UserRole } from "@/types/bakery";

export interface DemoCommand {
  id: string;
  label: string;
  subtitle: string;
  promptCard: PromptCardType;
  tone: "red" | "amber" | "green" | "blue";
}

export const DEMO_COMMANDS: DemoCommand[] = [
  {
    id: "ramesh_buns",
    label: "Ramesh Cafe-ge 50 buns credit",
    subtitle: "Triggers 18-day overdue block → Owner Approval Queue",
    promptCard: "Approval",
    tone: "red",
  },
  {
    id: "ganesh_puffs",
    label: "Ganesh Tea Stall 30 paneer puffs credit",
    subtitle: "Passes checks → Spoken Read-Back confirmation",
    promptCard: "Credit",
    tone: "amber",
  },
  {
    id: "lakshmi_maida",
    label: "Log 5 bags maida from Sri Lakshmi Traders",
    subtitle: "Supplier stock-in → Updates Raw Materials & Payables",
    promptCard: "Inventory",
    tone: "green",
  },
  {
    id: "check_bills",
    label: "Check due utility bills",
    subtitle: "Checks BESCOM & Shop Rent due amounts",
    promptCard: "Inventory",
    tone: "blue",
  },
  {
    id: "eod_counter_sales",
    label: "Log EOD counter sales ₹12,500",
    subtitle: "Counter collection → Adds Cash IN entry to Khata",
    promptCard: "Credit",
    tone: "green",
  },
  {
    id: "pay_lakshmi_supplier",
    label: "Paid ₹8,000 to Sri Lakshmi Traders",
    subtitle: "Supplier payment → Reduces Payable & logs Khata OUT",
    promptCard: "Inventory",
    tone: "amber",
  },
];

interface VoiceConsoleCardProps {
  role: UserRole;
  connectionState: LiveConnectionState;
  connectionError: string | null;
  micLevel: number;
  pttHeld: boolean;
  onMicClick: () => void;
  onPttStart: () => void;
  onPttEnd: () => void;
  onDisconnect: () => void;
  rnnoiseActive: boolean;
  onToggleRnnoise: () => void;
  micMode: MicMode;
  onToggleMicMode: () => void;
  activePromptCard: PromptCardType;
  onSelectPromptCard: (card: PromptCardType) => void;
  bargeInActive: boolean;
  onTriggerBargeIn: () => void;
  isBusy: boolean;
  highlightMic?: boolean;
  onRunDemoCommand: (cmd: DemoCommand) => void;
}

const PROMPT_CARDS: PromptCardType[] = ["Inventory", "Credit", "Approval"];

function connectionBadgeMeta(state: LiveConnectionState) {
  switch (state) {
    case "connecting":
      return {
        label: "Connecting",
        cls: "bg-[#E8F0FE] text-[#1A73E8]",
        dot: "bg-[#1A73E8] animate-pulse",
      };
    case "listening":
      return {
        label: "Listening",
        cls: "bg-[#E6F4EA] text-[#1E8E3E]",
        dot: "bg-[#1E8E3E] animate-pulse",
      };
    case "speaking":
      return {
        label: "Speaking",
        cls: "bg-[#E8F0FE] text-[#1A73E8]",
        dot: "bg-[#1A73E8] animate-pulse",
      };
    case "error":
      return {
        label: "Error",
        cls: "bg-[#FCE8E6] text-[#D93025]",
        dot: "bg-[#D93025]",
      };
    case "idle":
      return {
        label: "Idle",
        cls: "bg-[#F1F3F4] text-[#5F6368]",
        dot: "bg-[#5F6368]",
      };
  }
}

export function VoiceConsoleCard({
  role,
  connectionState,
  connectionError,
  micLevel,
  pttHeld,
  onMicClick,
  onPttStart,
  onPttEnd,
  onDisconnect,
  rnnoiseActive,
  onToggleRnnoise,
  micMode,
  onToggleMicMode,
  activePromptCard,
  onSelectPromptCard,
  bargeInActive,
  onTriggerBargeIn,
  isBusy,
  highlightMic = false,
  onRunDemoCommand,
}: VoiceConsoleCardProps) {
  const isConnected =
    connectionState === "listening" || connectionState === "speaking";
  const isConnecting = connectionState === "connecting";
  const isModelSpeaking = connectionState === "speaking";
  const badge = connectionBadgeMeta(connectionState);

  const isStreamingAudio =
    isConnected && !isModelSpeaking && (micMode === "Hands-Free" || pttHeld);

  const ringScale = isStreamingAudio
    ? 1 + Math.min(0.42, micLevel * 0.42)
    : isModelSpeaking
    ? 1.12
    : 1;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] p-4 sm:p-5 shadow-2xs min-w-0">
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#202124]">
              Voice Ops Console
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium ${badge.cls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-[#5F6368]">
            {role === "Dispatch Staff"
              ? "Kanglish & English voice dispatch · Gemini Live PCM audio"
              : "Owner voice override & ledger audit mode"}
          </p>
        </div>

        {bargeInActive && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FAD29C] bg-[#FEF7E0] px-2.5 py-1 text-sm font-semibold text-[#E37400] animate-pulse">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Barge-In Interrupt
          </span>
        )}
      </div>

      {/* Actionable Error Banner */}
      {connectionState === "error" && connectionError && (
        <div className="rounded-xl border border-[#FAD2CF] bg-[#FCE8E6]/80 px-3 py-2.5 text-sm text-[#D93025]">
          <div className="font-semibold">Voice Connection Error</div>
          <p className="mt-0.5 leading-relaxed break-words">{connectionError}</p>
        </div>
      )}

      {/* Status Chips Row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleRnnoise}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
            rnnoiseActive
              ? "bg-[#E6F4EA] text-[#1E8E3E] ring-1 ring-[#CEEAD6]"
              : "bg-[#F1F3F4] text-[#5F6368] ring-1 ring-[#E8EAED]"
          }`}
        >
          <AudioWaveform className="h-4 w-4 shrink-0" />
          Noise Gate {rnnoiseActive ? "Active" : "Off"}
        </button>

        <button
          type="button"
          onClick={onToggleMicMode}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-1.5 text-sm font-medium text-[#202124] hover:bg-[#F1F3F4] transition-colors cursor-pointer"
        >
          {micMode === "Hands-Free" ? (
            <Radio className="h-4 w-4 shrink-0 text-[#1A73E8]" />
          ) : (
            <Hand className="h-4 w-4 shrink-0 text-[#5F6368]" />
          )}
          {micMode}
        </button>

        <button
          type="button"
          onClick={onTriggerBargeIn}
          title="Manually interrupt assistant playback and unmute microphone"
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
            isModelSpeaking
              ? "bg-[#D93025] text-white shadow-2xs hover:bg-[#B3261E]"
              : bargeInActive
              ? "bg-[#FEF7E0] text-[#E37400] ring-1 ring-[#FAD29C]"
              : "bg-[#F8F9FA] text-[#5F6368] border border-[#E8EAED] hover:bg-[#FEF7E0] hover:text-[#E37400]"
          }`}
        >
          <Zap className="h-3.5 w-3.5 shrink-0" />
          {isModelSpeaking ? "Tap to Interrupt" : "Barge-In"}
        </button>
      </div>

      {/* Primary Mic Button with Dynamic Volume Ring */}
      <div
        className={`flex flex-col items-center justify-center rounded-2xl border px-4 py-5 transition-all ${
          highlightMic
            ? "border-[#1A73E8] bg-[#E8F0FE]/45 ring-2 ring-[#1A73E8]/35"
            : "border-[#E8EAED] bg-[#F8F9FA]"
        }`}
      >
        <div className="relative flex items-center justify-center">
          {isStreamingAudio ? (
            <>
              <span
                className="absolute h-24 w-24 rounded-full bg-[#1A73E8]/20 transition-transform duration-75"
                style={{ transform: `scale(${ringScale})` }}
              />
              <span className="animate-mic-ripple absolute h-24 w-24 rounded-full bg-[#1A73E8]/15" />
            </>
          ) : isModelSpeaking ? (
            <span
              className="absolute h-24 w-24 rounded-full bg-[#1E8E3E]/20 transition-transform duration-150"
              style={{ transform: `scale(${ringScale})` }}
            />
          ) : (
            <span className="absolute h-24 w-24 rounded-full border border-[#D2E3FC] bg-[#E8F0FE]/60 transition-transform duration-300" />
          )}

          <button
            type="button"
            disabled={isConnecting}
            onClick={() => {
              if (!isConnected || micMode === "Hands-Free") {
                onMicClick();
              }
            }}
            onPointerDown={() => {
              if (isConnected && micMode === "Hold-to-Talk") {
                onPttStart();
              }
            }}
            onPointerUp={() => {
              if (isConnected && micMode === "Hold-to-Talk") {
                onPttEnd();
              }
            }}
            onPointerLeave={() => {
              if (isConnected && micMode === "Hold-to-Talk" && pttHeld) {
                onPttEnd();
              }
            }}
            onPointerCancel={() => {
              if (isConnected && micMode === "Hold-to-Talk" && pttHeld) {
                onPttEnd();
              }
            }}
            aria-label={
              isConnected
                ? micMode === "Hold-to-Talk"
                  ? "Hold to talk"
                  : "Stop live voice session"
                : "Start live voice session"
            }
            className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-md transition-all duration-150 select-none cursor-pointer disabled:opacity-70 ${
              isConnected
                ? micMode === "Hold-to-Talk"
                  ? pttHeld
                    ? "bg-[#1E8E3E] text-white scale-105"
                    : "bg-[#1A73E8] text-white hover:bg-[#1765CC]"
                  : "bg-[#D93025] text-white hover:bg-[#C5221F] scale-105"
                : "bg-[#1A73E8] text-white hover:bg-[#1765CC] active:scale-95"
            }`}
          >
            {isConnecting ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : isModelSpeaking && !pttHeld ? (
              <Volume2 className="h-8 w-8 animate-pulse" />
            ) : isConnected && micMode === "Hands-Free" ? (
              <MicOff className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-1.5">
            {isConnecting ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A73E8]">
                <Sparkles className="h-4 w-4 animate-pulse shrink-0" />
                Minting token &amp; opening Gemini Live stream...
              </span>
            ) : isModelSpeaking ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E8E3E]">
                <span className="h-2 w-2 rounded-full bg-[#1E8E3E] animate-pulse shrink-0" />
                Assistant Speaking · Mic muted (anti-bleed)
              </span>
            ) : isConnected ? (
              micMode === "Hold-to-Talk" ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A73E8]">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      pttHeld ? "bg-[#1E8E3E] animate-pulse" : "bg-[#1A73E8]"
                    }`}
                  />
                  {pttHeld
                    ? "Streaming Audio... Release to send"
                    : "Connected · Hold Mic or Spacebar to talk"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A73E8]">
                  <span className="h-2 w-2 rounded-full bg-[#1A73E8] animate-pulse shrink-0" />
                  Live Hands-Free · 20ms PCM + 0.015 RMS Gate
                </span>
              )
            ) : (
              <span className="text-sm font-medium text-[#202124]">
                Tap Mic to Start Live Voice Ops
              </span>
            )}
          </div>

          <p className="text-sm text-[#5F6368]">
            {isConnected
              ? `AGC Off · 0.015 RMS Gate · Low VAD · ${
                  rnnoiseActive ? "High-pass filter ON" : "High-pass OFF"
                }`
              : "16kHz 20ms AudioWorklet · AGC Off · Low VAD · Ephemeral token"}
          </p>

          {isModelSpeaking && (
            <button
              type="button"
              onClick={onTriggerBargeIn}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#D93025] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#B3261E] cursor-pointer"
            >
              <Zap className="h-4 w-4 shrink-0" />
              Tap to Interrupt
            </button>
          )}

          {isConnected && micMode === "Hold-to-Talk" && (
            <button
              type="button"
              onClick={onDisconnect}
              className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#FAD2CF] bg-[#FFFFFF] px-4 py-1.5 text-sm font-medium text-[#D93025] hover:bg-[#FCE8E6] cursor-pointer"
            >
              <Power className="h-3.5 w-3.5 shrink-0" />
              End Live Session
            </button>
          )}
        </div>
      </div>

      {/* Active Prompt Card Selector */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-[#5F6368]">Active Prompt Card</span>
          <span className="font-mono text-sm text-[#1A73E8]">
            {activePromptCard}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8F9FA] p-1 border border-[#E8EAED]">
          {PROMPT_CARDS.map((card) => {
            const active = activePromptCard === card;
            return (
              <button
                key={card}
                type="button"
                onClick={() => onSelectPromptCard(card)}
                className={`min-h-10 rounded-lg py-1.5 text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? "bg-[#FFFFFF] text-[#1A73E8] shadow-2xs ring-1 ring-[#D2E3FC]"
                    : "text-[#5F6368] hover:text-[#202124]"
                }`}
              >
                {card}
              </button>
            );
          })}
        </div>
      </div>

      {/* Command Simulator Box (6 compact chips) */}
      <div className="flex flex-col gap-2 rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#202124]">
            <Terminal className="h-4 w-4 text-[#1A73E8] shrink-0" />
            Command Simulator
          </div>
          <span className="text-sm text-[#5F6368]">
            Executes live API tools
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {DEMO_COMMANDS.map((cmd) => {
            const badgeStyle =
              cmd.tone === "red"
                ? "bg-[#FCE8E6] text-[#D93025] border-[#FAD2CF]"
                : cmd.tone === "amber"
                ? "bg-[#FEF7E0] text-[#E37400] border-[#FAD29C]"
                : cmd.tone === "green"
                ? "bg-[#E6F4EA] text-[#1E8E3E] border-[#CEEAD6]"
                : "bg-[#E8F0FE] text-[#1A73E8] border-[#D2E3FC]";

            const dotColor =
              cmd.tone === "red"
                ? "bg-[#D93025]"
                : cmd.tone === "amber"
                ? "bg-[#E37400]"
                : cmd.tone === "green"
                ? "bg-[#1E8E3E]"
                : "bg-[#1A73E8]";

            return (
              <button
                key={cmd.id}
                type="button"
                disabled={isBusy}
                onClick={() => onRunDemoCommand(cmd)}
                className="group flex min-h-11 flex-col items-start gap-1 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2.5 text-left transition-all hover:border-[#1A73E8]/50 hover:shadow-xs active:scale-[0.99] disabled:opacity-50 cursor-pointer min-w-0"
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-2 min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold text-[#202124] group-hover:text-[#1A73E8] min-w-0 break-words">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                    “{cmd.label}”
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-sm font-medium ${badgeStyle}`}
                  >
                    {cmd.promptCard}
                  </span>
                </div>
                <span className="pl-4 text-sm text-[#5F6368] break-words">
                  {cmd.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
