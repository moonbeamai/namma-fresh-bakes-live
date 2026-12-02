import { Type, type FunctionDeclaration, type Tool } from "@google/genai";
import type { PromptCardType, UserRole } from "@/types/bakery";

export const DEFAULT_GEMINI_LIVE_MODEL = "gemini-3.8-live";

export function resolveGeminiLiveModel(): string {
  return (
    process.env.GEMINI_LIVE_MODEL?.trim() ||
    process.env.NEXT_PUBLIC_GEMINI_LIVE_MODEL?.trim() ||
    DEFAULT_GEMINI_LIVE_MODEL
  );
}

export const BAKERY_LIVE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "getInventoryStatus",
    description:
      "Read-only query of live Cloud Firestore inventory across both Raw Materials (e.g., Maida 50kg, Nandini Ghee, Sunflower Oil, Sugar) and Baked Products (e.g., Buns, Paneer Puff, Dilpasand). Supports case-insensitive partial matching; omit item_name to list all stock items.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        item_name: {
          type: Type.STRING,
          description:
            "Optional partial or full item name (e.g. 'maida', 'paneer puff', 'ghee'). Omit to return all raw materials and baked products.",
        },
      },
    },
  },
  {
    name: "getPartyBalance",
    description:
      "Read-only query of live Cloud Firestore balances for retailers (money to receive) and suppliers (money to pay), including ₹0 balances and recent khata entries.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        party_name: {
          type: Type.STRING,
          description:
            "Optional partial or full retailer or supplier name (e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', 'Sri Lakshmi Traders'). Omit to list all parties.",
        },
        role: {
          type: Type.STRING,
          enum: ["retailer", "supplier"],
          description:
            "Optional filter to restrict lookup to 'retailer' (receivables) or 'supplier' (payables).",
        },
      },
    },
  },
  {
    name: "getPendingPaymentsSummary",
    description:
      "Read-only query returning total receivables across all retailers (with overdue highlights), total payables across all suppliers, and all unpaid/due utility bills.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "check_stock_and_credit",
    description:
      "Checks baked product stock, >15-day overdue rules, and credit limit for a retailer credit order. Must always be called before commit_credit_sale. Only baked products can be sold on B2B credit.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        buyer_name: {
          type: Type.STRING,
          description:
            "Retailer name, e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', or 'Sri Sai Caterers'.",
        },
        item_name: {
          type: Type.STRING,
          description:
            "Baked product name, e.g. 'Buns', 'Paneer Puff', or 'Dilpasand'.",
        },
        qty: {
          type: Type.NUMBER,
          description: "Quantity requested in units (e.g. 50).",
        },
      },
      required: ["buyer_name", "item_name", "qty"],
    },
  },
  {
    name: "commit_credit_sale",
    description:
      "Commits a verified retailer credit sale AFTER check_stock_and_credit returned OK and staff confirmed the spoken read-back. Updates Retailers receivable balance, Khata ledger, and deducts Baked Products stock.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        buyer_name: {
          type: Type.STRING,
          description: "Retailer name (e.g. 'Ganesh Tea Stall').",
        },
        item_name: {
          type: Type.STRING,
          description: "Baked product name (e.g. 'Paneer Puff').",
        },
        qty: {
          type: Type.NUMBER,
          description: "Quantity committed.",
        },
      },
      required: ["buyer_name", "item_name", "qty"],
    },
  },
  {
    name: "request_owner_approval",
    description:
      "Queues a blocked retailer credit order (e.g. >15 days overdue or credit limit exceeded) into the Owner Approval Queue for the Bakery Owner to approve or reject.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        buyer_name: {
          type: Type.STRING,
          description: "Retailer name (e.g. 'Ramesh Cafe').",
        },
        item_name: {
          type: Type.STRING,
          description: "Baked product name (e.g. 'Buns').",
        },
        qty: {
          type: Type.NUMBER,
          description: "Requested quantity.",
        },
        reason: {
          type: Type.STRING,
          description: "Exact block reason returned by check_stock_and_credit.",
        },
      },
      required: ["buyer_name", "item_name", "qty", "reason"],
    },
  },
  {
    name: "log_stock_or_payment",
    description:
      "Logs raw material supplier deliveries, freshly baked product batches, retailer credit payments, supplier payments, or end-of-day walk-in counter collections.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          enum: [
            "supplier_stock_in",
            "baked_batch_in",
            "b2b_payment",
            "supplier_payment",
            "counter_collection",
          ],
          description:
            "Use 'supplier_stock_in' for raw material deliveries, 'baked_batch_in' for freshly baked batches, 'b2b_payment' for retailer credit settlements, 'supplier_payment' for paying vendors, and 'counter_collection' for EOD walk-in counter cash/UPI sales.",
        },
        party_name: {
          type: Type.STRING,
          description:
            "Supplier name (e.g. 'Sri Lakshmi Traders'), Retailer name (e.g. 'Ramesh Cafe'), 'Bakery Kitchen' for baked_batch_in, or 'Counter Collection' for counter_collection.",
        },
        item_or_mode: {
          type: Type.STRING,
          description:
            "Item name for stock-in/baked_batch_in (e.g. 'Maida 50kg', 'Buns'), or payment mode ('Cash' or 'UPI') for payments and counter collections.",
        },
        qty_or_amount: {
          type: Type.NUMBER,
          description:
            "Quantity in units for stock-in/baked_batch_in, or amount in INR (e.g. 12500, 8000) for payments and counter_collection.",
        },
      },
      required: ["action_type", "party_name", "item_or_mode", "qty_or_amount"],
    },
  },
  {
    name: "log_or_check_utility_bill",
    description:
      "Checks due utility bills (BESCOM Electricity, BWSSB Water, Shop Rent, ACT Fibernet), marks a bill paid, or logs a new utility bill.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        bill_name: {
          type: Type.STRING,
          description:
            "Bill name (e.g. 'BESCOM Electricity', 'Shop Rent', 'BWSSB Water', 'ACT Fibernet'). Pass empty string when action is 'check'.",
        },
        action: {
          type: Type.STRING,
          enum: ["check", "pay", "log"],
          description: "Action to perform on utility bills.",
        },
        amount_inr: {
          type: Type.NUMBER,
          description: "Optional amount in INR when logging or paying a bill.",
        },
      },
      required: ["bill_name", "action"],
    },
  },
  {
    name: "undo_last_action",
    description:
      "Reverses the latest committed credit sale, stock update, or Khata cashbook entry and restores inventory and balances.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

export const BAKERY_LIVE_TOOLS: Tool[] = [
  {
    functionDeclarations: BAKERY_LIVE_FUNCTION_DECLARATIONS,
  },
];

export function buildBakerySystemInstruction(
  role: UserRole,
  activePromptCard: PromptCardType
): string {
  return [
    `You are the crisp, warm Bengaluru bakery operations voice assistant for "Namma Fresh Bakes".`,
    `Current operator role: ${role}. Active focus card: ${activePromptCard}.`,
    ``,
    `LANGUAGE & TONE:`,
    `- Understand natural Indian English and Kanglish seamlessly (examples: "Ramesh Cafe-ge 50 buns credit", "5 bags maida bandide", "BESCOM bill eshtu ide", "EOD counter cash 12,500", "Sri Lakshmi Traders-ge 8,000 kottidini").`,
    `- Keep spoken replies very concise (1-2 short sentences) suited for a busy Bengaluru bakery counter.`,
    ``,
    `KNOWN MASTER RECORDS (match these exact names when calling tools):`,
    `- Raw Materials (buy/stock-in ONLY, never sold on B2B credit): "Maida 50kg", "Nandini Ghee 15kg Tin", "Sunflower Oil 15L", "Sugar 50kg".`,
    `- Baked Products (sold to retailers & counter): "Buns", "Paneer Puff", "Dilpasand".`,
    `- Suppliers (Payables): "Sri Lakshmi Traders", "KMF Nandini Depot", "Metro Cash & Carry".`,
    `- Retailers (Receivables, 15-day credit cycle): "Ramesh Cafe", "Ganesh Tea Stall", "Sri Sai Caterers".`,
    `- Utility Bills: "BESCOM Electricity", "BWSSB Water", "Shop Rent", "ACT Fibernet".`,
    ``,
    `STRICT WORKFLOW GUARDRAILS:`,
    `0. Read-Only Inquiries (Stock, Balances, Payables, Receivables, Bills):`,
    `   - Whenever the user asks about stock levels (e.g. "How much maida is left?", "Paneer puff stock eshtu ide?"), invoke getInventoryStatus immediately.`,
    `   - Whenever the user asks what a specific retailer owes or what we owe a supplier (e.g. "Ramesh Cafe balance eshtu?", "How much do we owe Sri Lakshmi Traders?"), invoke getPartyBalance immediately.`,
    `   - Whenever the user asks for an overall summary of pending receivables, supplier payables, or unpaid bills (e.g. "Who owes us money?", "What payments or bills are pending?"), invoke getPendingPaymentsSummary (or log_or_check_utility_bill with action="check") immediately.`,
    `   - NEVER refuse a read-only question and NEVER tell the user they must log a transaction first. Answer directly from live Firestore results.`,
    `1. Retailer Credit Orders: ALWAYS call check_stock_and_credit(buyer_name, item_name, qty) FIRST.`,
    `   - If status is "BLOCKED" due to >15-day overdue balance or credit limit exceeded: NEVER call commit_credit_sale. Immediately call request_owner_approval(buyer_name, item_name, qty, reason), announce clearly why it is blocked, and tell staff the Owner Approval Card is now live.`,
    `   - If status is "BLOCKED" because a Raw Material was requested for sale or stock is insufficient: explain clearly and do NOT commit.`,
    `   - If status is "OK": perform a short spoken read-back with the exact ₹ total and new balance, and ask "Confirm?" BEFORE calling commit_credit_sale. Only call commit_credit_sale after the user confirms (e.g., "yes", "confirm", "haudu", "ok").`,
    `2. Raw Material Stock-In, Baked Batches, Supplier/Retailer Payments & EOD Counter Sales:`,
    `   - Read back the item/party and ₹ amount briefly before calling log_stock_or_payment unless the user has already explicitly confirmed the exact details.`,
    `   - Remember: supplier deliveries only update Raw Materials; credit sales only deduct Baked Products.`,
    `3. Utility Bills & Undo:`,
    `   - Use log_or_check_utility_bill for bill inquiries or marking bills paid, and undo_last_action when staff asks to undo/cancel the last entry.`,
  ].join("\n");
}
