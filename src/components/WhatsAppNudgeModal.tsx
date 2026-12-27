"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  IndianRupee,
  MessageCircle,
  Phone,
  Save,
  X,
} from "lucide-react";
import {
  buildUpiPaymentLink,
  DEFAULT_BAKERY_UPI_ID,
  DEFAULT_CREDIT_PERIOD_DAYS,
} from "@/lib/creditReminders";
import {
  buildWhatsAppKhataNudge,
  normalizeWhatsAppDigits,
  type NudgeLanguage,
} from "@/lib/whatsappNudge";

export interface WhatsAppNudgeModalTarget {
  buyerId: string;
  retailerName: string;
  balanceInr: number;
  phone: string;
  recentItemsSummary: string;
  language: NudgeLanguage;
  creditPeriodDays?: number;
  daysElapsed?: number;
  daysRemaining?: number;
  bakeryUpiId?: string;
  initialMessage?: string;
  openedAt: number;
}

interface WhatsAppNudgeModalProps {
  target: WhatsAppNudgeModalTarget;
  isBusy: boolean;
  onClose: () => void;
  onSaveContact: (payload: {
    buyerId: string;
    partyName: string;
    phone: string;
    preferredLanguage: NudgeLanguage;
  }) => Promise<boolean>;
  onSaveBakeryUpiId: (upiId: string) => Promise<boolean>;
}

const LANGUAGE_OPTIONS: { code: NudgeLanguage; label: string }[] = [
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "hi", label: "हिंदी (Hindi)" },
  { code: "en", label: "English" },
];

export function WhatsAppNudgeModal({
  target,
  isBusy,
  onClose,
  onSaveContact,
  onSaveBakeryUpiId,
}: WhatsAppNudgeModalProps) {
  const initialUpiId = target.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID;

  const [language, setLanguage] = useState<NudgeLanguage>(target.language);
  const [phone, setPhone] = useState<string>(target.phone);
  const [savedPhoneSnapshot, setSavedPhoneSnapshot] = useState<string>(
    target.phone
  );
  const [bakeryUpiId, setBakeryUpiId] = useState<string>(initialUpiId);
  const [savedUpiSnapshot, setSavedUpiSnapshot] =
    useState<string>(initialUpiId);

  const [message, setMessage] = useState<string>(() => {
    if (target.initialMessage?.trim()) return target.initialMessage;
    return buildWhatsAppKhataNudge({
      retailerName: target.retailerName,
      balanceInr: target.balanceInr,
      recentItemsSummary: target.recentItemsSummary,
      language: target.language,
      phone: target.phone,
      bakeryUpiId: initialUpiId,
      creditPeriodDays: target.creditPeriodDays,
      daysElapsed: target.daysElapsed,
      daysRemaining: target.daysRemaining,
    }).message;
  });

  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [contactSavedNotice, setContactSavedNotice] = useState(false);
  const [upiSavedNotice, setUpiSavedNotice] = useState(false);

  const phoneDirty = phone.trim() !== savedPhoneSnapshot.trim();
  const upiDirty = bakeryUpiId.trim() !== savedUpiSnapshot.trim();

  const liveUpiLink = useMemo(
    () =>
      buildUpiPaymentLink({
        bakeryUpiId,
        retailerName: target.retailerName,
        amountInr: target.balanceInr,
      }),
    [bakeryUpiId, target.retailerName, target.balanceInr]
  );

  const liveWhatsappUrl = useMemo(() => {
    const digits = normalizeWhatsAppDigits(phone);
    const encoded = encodeURIComponent(message);
    return digits.length >= 10
      ? `https://wa.me/${digits}?text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;
  }, [phone, message]);

  const regenerateMessage = (nextLang: NudgeLanguage, nextUpiId: string) => {
    const regenerated = buildWhatsAppKhataNudge({
      retailerName: target.retailerName,
      balanceInr: target.balanceInr,
      recentItemsSummary: target.recentItemsSummary,
      language: nextLang,
      phone,
      bakeryUpiId: nextUpiId,
      creditPeriodDays: target.creditPeriodDays,
      daysElapsed: target.daysElapsed,
      daysRemaining: target.daysRemaining,
    });
    setMessage(regenerated.message);
  };

  const handleLanguageSwitch = (nextLang: NudgeLanguage) => {
    setLanguage(nextLang);
    regenerateMessage(nextLang, bakeryUpiId);
  };

  const handleUpiChange = (nextUpi: string) => {
    setBakeryUpiId(nextUpi);
    regenerateMessage(language, nextUpi);
  };

  const handleSavePhone = async () => {
    const ok = await onSaveContact({
      buyerId: target.buyerId,
      partyName: target.retailerName,
      phone: phone.trim(),
      preferredLanguage: language,
    });
    if (ok) {
      setSavedPhoneSnapshot(phone.trim());
      setContactSavedNotice(true);
      setTimeout(() => setContactSavedNotice(false), 2000);
    }
  };

  const handleSaveUpiId = async () => {
    const ok = await onSaveBakeryUpiId(bakeryUpiId.trim());
    if (ok) {
      setSavedUpiSnapshot(bakeryUpiId.trim());
      setUpiSavedNotice(true);
      setTimeout(() => setUpiSavedNotice(false), 2000);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCopyUpiLink = async () => {
    if (!liveUpiLink) return;
    try {
      await navigator.clipboard.writeText(liveUpiLink);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleOpenWhatsApp = () => {
    if (phoneDirty && phone.trim()) {
      void onSaveContact({
        buyerId: target.buyerId,
        partyName: target.retailerName,
        phone: phone.trim(),
        preferredLanguage: language,
      }).then((ok) => {
        if (ok) setSavedPhoneSnapshot(phone.trim());
      });
    }
    if (upiDirty) {
      void onSaveBakeryUpiId(bakeryUpiId.trim()).then((ok) => {
        if (ok) setSavedUpiSnapshot(bakeryUpiId.trim());
      });
    }
    window.open(liveWhatsappUrl, "_blank", "noopener,noreferrer");
  };

  const hasCountdown =
    target.balanceInr > 0 &&
    typeof target.daysElapsed === "number" &&
    typeof target.daysRemaining === "number";
  const periodDays = target.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="WhatsApp Khata Nudge"
    >
      <div className="my-auto flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E8EAED] bg-[#FFFFFF] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAED] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F4EA] text-[#1E8E3E] border border-[#CEEAD6]">
              <MessageCircle className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-base font-semibold text-[#202124]">
                  WhatsApp Khata Nudge
                </h3>
                <span className="rounded-full bg-[#E6F4EA] px-2.5 py-0.5 font-mono text-sm font-bold text-[#1E8E3E]">
                  ₹{target.balanceInr.toLocaleString("en-IN")} Due
                </span>
                {hasCountdown && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold ${target.daysRemaining! < 0
                        ? "bg-[#FCE8E6] text-[#D93025]"
                        : target.daysElapsed! >= 10 || target.daysRemaining! <= 5
                          ? "bg-[#FEF7E0] text-[#B06000]"
                          : "bg-[#E8F0FE] text-[#1A73E8]"
                      }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {target.daysRemaining! < 0
                      ? `Overdue ${Math.abs(target.daysRemaining!)}d`
                      : `Day ${target.daysElapsed}/${periodDays} • ${target.daysRemaining}d left`}
                  </span>
                )}
              </div>
              <p className="text-sm text-[#5F6368]">
                {target.retailerName}
                {target.recentItemsSummary
                  ? ` · ${target.recentItemsSummary}`
                  : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp Nudge Modal"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full p-2 text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Language Switcher Pills */}
          <div>
            <label className="block text-sm font-semibold text-[#5F6368] mb-1.5">
              Reminder Language
            </label>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-1.5">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleLanguageSwitch(opt.code)}
                    className={`min-h-10 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-all cursor-pointer ${active
                        ? "bg-[#FFFFFF] text-[#1E8E3E] shadow-2xs ring-1 ring-[#CEEAD6]"
                        : "text-[#5F6368] hover:text-[#202124]"
                      }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contact & Bakery UPI ID Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Retailer Phone */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="nudge-retailer-phone"
                  className="text-sm font-semibold text-[#5F6368]"
                >
                  Retailer WhatsApp Number
                </label>
                {contactSavedNotice && (
                  <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-[#1E8E3E]">
                    <Check className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
                  <input
                    id="nudge-retailer-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 12345"
                    className="w-full min-h-11 rounded-xl border border-[#E8EAED] bg-[#FFFFFF] pl-9 pr-3 py-2 text-sm font-mono text-[#202124] focus:border-[#1E8E3E] focus:outline-none"
                  />
                </div>
                {phoneDirty && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSavePhone()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#CEEAD6] bg-[#E6F4EA] px-3 py-2 text-sm font-semibold text-[#1E8E3E] hover:bg-[#1E8E3E] hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    Save
                  </button>
                )}
              </div>
            </div>

            {/* Editable Bakery UPI ID */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="nudge-bakery-upi"
                  className="text-sm font-semibold text-[#5F6368]"
                >
                  Your Bakery UPI ID
                </label>
                {upiSavedNotice && (
                  <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-[#1E8E3E]">
                    <Check className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1A73E8]" />
                  <input
                    id="nudge-bakery-upi"
                    type="text"
                    value={bakeryUpiId}
                    onChange={(e) => handleUpiChange(e.target.value)}
                    placeholder="nammafreshbakes@okicici"
                    className="w-full min-h-11 rounded-xl border border-[#D2E3FC] bg-[#FFFFFF] pl-9 pr-3 py-2 text-sm font-mono text-[#202124] focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>
                {upiDirty && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSaveUpiId()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D2E3FC] bg-[#E8F0FE] px-3 py-2 text-sm font-semibold text-[#1A73E8] hover:bg-[#1A73E8] hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    Save UPI
                  </button>
                )}
              </div>
            </div>
          </div>

          {!normalizeWhatsAppDigits(phone) && (
            <p className="text-sm text-[#5F6368]">
              No phone number saved — &quot;Open WhatsApp&quot; will let you pick the contact inside WhatsApp.
            </p>
          )}

          {/* Editable Message Preview */}
          <div>
            <label
              htmlFor="nudge-message-preview"
              className="block text-sm font-semibold text-[#5F6368] mb-1.5"
            >
              Editable Message Preview (with 15-Day Window &amp; UPI Link)
            </label>
            <textarea
              id="nudge-message-preview"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3 text-sm leading-relaxed text-[#202124] focus:border-[#1E8E3E] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAED] bg-[#F8F9FA] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8EAED] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {liveUpiLink && (
              <button
                type="button"
                onClick={() => void handleCopyUpiLink()}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${copiedUpi
                    ? "border-[#CEEAD6] bg-[#E6F4EA] text-[#1E8E3E]"
                    : "border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8] hover:bg-[#D2E3FC]/70"
                  }`}
              >
                {copiedUpi ? (
                  <>
                    <Check className="h-4 w-4 text-[#1E8E3E]" />
                    UPI Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy UPI Link
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${copiedMessage
                  ? "border-[#CEEAD6] bg-[#E6F4EA] text-[#1E8E3E]"
                  : "border-[#E8EAED] bg-[#FFFFFF] text-[#202124] hover:bg-[#F1F3F4]"
                }`}
            >
              {copiedMessage ? (
                <>
                  <Check className="h-4 w-4 text-[#1E8E3E]" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#5F6368]" />
                  Copy Message
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenWhatsApp}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1E8E3E] px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-[#187734] cursor-pointer"
            >
              <ExternalLink className="h-4 w-4" />
              Open WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
