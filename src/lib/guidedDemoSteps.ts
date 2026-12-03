export type DemoStepId =
  | "voice_lookup"
  | "overnight_briefing"
  | "bill_scanner"
  | "whatsapp_nudge"
  | "daily_pulse"
  | "gst_export";

export interface DemoSamplePrompt {
  id: string;
  languageLabel: string;
  text: string;
  fallbackTool: "checkItemStock" | "checkPartyBalance";
  fallbackArgs: Record<string, string>;
}

export interface GuidedDemoStep {
  stepNumber: number;
  id: DemoStepId;
  title: string;
  shortTag: string;
  valueCallout: string;
  tryActionLabel: string;
  samplePrompts?: DemoSamplePrompt[];
}

export const GUIDED_DEMO_STEPS: GuidedDemoStep[] = [
  {
    stepNumber: 1,
    id: "voice_lookup",
    title: "Multilingual Voice Inventory & Khata Lookup",
    shortTag: "Gemini 3.8 Live · Voice",
    valueCallout:
      "Staff and owners query live Cloud Firestore inventory and party balances hands-free in Kannada, Hindi, Tamil, Telugu, or Indian English. Gemini invokes read-only Firestore tools immediately without requiring a sale or form entry first.",
    tryActionLabel: "Try This Step (Focus Mic & Test)",
    samplePrompts: [
      {
        id: "kn_maida",
        languageLabel: "ಕನ್ನಡ",
        text: "ನಮ್ಮ ಹತ್ರ ಮೈದಾ ಎಷ್ಟಿದೆ?",
        fallbackTool: "checkItemStock",
        fallbackArgs: { itemName: "Maida" },
      },
      {
        id: "en_ramesh",
        languageLabel: "English",
        text: "How much does Ramesh Cafe owe us?",
        fallbackTool: "checkPartyBalance",
        fallbackArgs: { partyName: "Ramesh Cafe" },
      },
    ],
  },
  {
    stepNumber: 2,
    id: "overnight_briefing",
    title: "Overnight Order Capture & 4:00 AM Morning Briefing",
    shortTag: "Overnight Desk · Batch Ops",
    valueCallout:
      "Late-night buyer pre-orders queue safely in Cloud Firestore (e.g. 105 pieces / ₹2,450 across Ramesh Cafe & Sri Krishna Bakery) without deducting today's stock early. At 4:00 AM, Morning Briefing aggregates totals and dispatches straight to Retailers & Khata in one click.",
    tryActionLabel: "Try This Step (Open Morning Briefing)",
  },
  {
    stepNumber: 3,
    id: "bill_scanner",
    title: "Multimodal Supplier Challan & Bill Scanner",
    shortTag: "Gemini Vision · OCR",
    valueCallout:
      "Upload or snap a supplier challan, BESCOM/BWSSB bill, or handwritten expense slip to extract structured line items via server-side Gemini Vision. Everything lands in an editable owner-approval card before writing atomically to Cloud Firestore.",
    tryActionLabel: "Try This Step (Open Bill Scanner)",
  },
  {
    stepNumber: 4,
    id: "whatsapp_nudge",
    title: "One-Tap WhatsApp Khata Nudge (Kannada / Hindi / English)",
    shortTag: "B2B Collections · wa.me",
    valueCallout:
      "Recover overdue receivables from the ₹11,900 open Khata book without awkward manual follow-ups. Open any pending retailer such as Ramesh Cafe, switch between Kannada, Hindi, and English templates, and launch WhatsApp via wa.me in one tap.",
    tryActionLabel: "Try This Step (Open Ramesh Cafe Nudge)",
  },
  {
    stepNumber: 5,
    id: "daily_pulse",
    title: "Owner Daily Profit & Cashflow Pulse",
    shortTag: "Executive P&L · IST",
    valueCallout:
      "Track Today's Gross Sales, Cash Collected, Outflows, Net Daily Cashflow, operational Gross Margin, and live Working Capital (To Receive − To Pay − Unpaid Bills) in real time. Tap Read Pulse Aloud or ask Gemini Live hands-free.",
    tryActionLabel: "Try This Step (Open Daily Pulse)",
  },
  {
    stepNumber: 6,
    id: "gst_export",
    title: "One-Click GST 2.0 & Accountant CSV Export + Sandbox Reset",
    shortTag: "CA-Ready · UTF-8 BOM",
    valueCallout:
      "Generate 4 Excel-ready UTF-8 BOM CSV registers covering GST 2.0 (0% Nil-rated plain bread vs 5% CGST+SGST bakery items under HSN 1905), Party Ledger, Closing Inventory Valuation, and Utility Bills. Reset Demo Data restores baseline anytime.",
    tryActionLabel: "Try This Step (Open GST & CSV Export)",
  },
];
