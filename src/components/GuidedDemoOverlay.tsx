"use client";

import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  GUIDED_DEMO_STEPS,
  type DemoSamplePrompt,
  type GuidedDemoStep,
} from "@/lib/guidedDemoSteps";

interface GuidedDemoOverlayProps {
  currentStepIndex: number;
  liveConnected: boolean;
  isBusy: boolean;
  isResetting: boolean;
  onSelectStep: (index: number) => void;
  onTryCurrentStep: (step: GuidedDemoStep) => void;
  onRunSamplePrompt: (prompt: DemoSamplePrompt) => void;
  onResetDemo: () => void;
  onExitTour: () => void;
}

export function GuidedDemoOverlay({
  currentStepIndex,
  liveConnected,
  isBusy,
  isResetting,
  onSelectStep,
  onTryCurrentStep,
  onRunSamplePrompt,
  onResetDemo,
  onExitTour,
}: GuidedDemoOverlayProps) {
  const totalSteps = GUIDED_DEMO_STEPS.length;
  const safeIndex = Math.max(0, Math.min(totalSteps - 1, currentStepIndex));
  const step = GUIDED_DEMO_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === totalSteps - 1;

  return (
    <aside
      aria-label="Guided Judge and Buyer Demo Tour"
      className="fixed bottom-12 right-3 left-3 sm:left-auto sm:right-5 sm:w-[400px] z-[60] rounded-2xl border border-[#D2E3FC] bg-[#FFFFFF] shadow-2xl overflow-hidden"
    >
      {/* Top Google Blue accent bar */}
      <div
        className="h-1 w-full"
        style={{
          background:
            "linear-gradient(90deg, #1A73E8 0%, #34A853 50%, #FBBC04 100%)",
        }}
      />

      <div className="p-4 space-y-3">
        {/* Step Progress & Exit */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#1A73E8] px-2.5 py-0.5 text-[10px] font-bold text-white">
              <Sparkles className="h-2.5 w-2.5" />
              Step {step.stepNumber} of {totalSteps}
            </span>
            <span className="rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1A73E8] truncate">
              {step.shortTag}
            </span>
          </div>

          <button
            type="button"
            onClick={onExitTour}
            aria-label="Exit Guided Tour"
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            Exit Tour
          </button>
        </div>

        {/* Clickable Progress Dots */}
        <div className="flex items-center gap-1.5">
          {GUIDED_DEMO_STEPS.map((s, idx) => {
            const active = idx === safeIndex;
            const visited = idx < safeIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectStep(idx)}
                title={`Step ${s.stepNumber}: ${s.title}`}
                aria-label={`Jump to Step ${s.stepNumber}: ${s.title}`}
                className={`h-1.5 flex-1 rounded-full transition-all cursor-pointer ${
                  active
                    ? "bg-[#1A73E8]"
                    : visited
                    ? "bg-[#34A853]/70 hover:bg-[#34A853]"
                    : "bg-[#E8EAED] hover:bg-[#DADCE0]"
                }`}
              />
            );
          })}
        </div>

        {/* Title & 2-Sentence Business/Technical Callout */}
        <div>
          <h3 className="text-sm font-semibold text-[#202124] leading-snug">
            {step.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5F6368]">
            {step.valueCallout}
          </p>
        </div>

        {/* Step 1 Interactive Multilingual Sample Prompts */}
        {step.samplePrompts && step.samplePrompts.length > 0 && (
          <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold text-[#5F6368]">
              <span>One-Click Sample Prompts</span>
              <span className="text-[#1A73E8]">
                {liveConnected ? "Sends to Gemini Live" : "Runs live Firestore lookup"}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              {step.samplePrompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRunSamplePrompt(prompt)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#D2E3FC] bg-[#FFFFFF] px-2.5 py-1.5 text-left text-[11px] font-medium text-[#202124] hover:bg-[#E8F0FE]/60 disabled:opacity-50 cursor-pointer"
                >
                  <span className="truncate">{prompt.text}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1A73E8] shrink-0">
                    <Mic className="h-2.5 w-2.5" />
                    {prompt.languageLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Primary Try Action + Reset Demo Data */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onTryCurrentStep(step)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {step.tryActionLabel}
          </button>

          <button
            type="button"
            disabled={isResetting || isBusy}
            onClick={onResetDemo}
            title="Reset Demo Data back to baseline"
            className="inline-flex items-center gap-1 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RotateCcw
              className={`h-3.5 w-3.5 text-[#5F6368] ${
                isResetting ? "animate-spin" : ""
              }`}
            />
            Reset Demo Data
          </button>
        </div>

        {/* Previous / Next Navigation */}
        <div className="flex items-center justify-between gap-2 border-t border-[#E8EAED] pt-2.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onSelectStep(Math.max(0, safeIndex - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#5F6368] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onExitTour}
              className="inline-flex items-center gap-1 rounded-full bg-[#1E8E3E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#187734] cursor-pointer"
            >
              Finish Tour
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onSelectStep(Math.min(totalSteps - 1, safeIndex + 1))
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#D2E3FC] bg-[#E8F0FE] px-3.5 py-1.5 text-xs font-semibold text-[#1A73E8] hover:bg-[#D2E3FC]/70 cursor-pointer"
            >
              Next Step
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
