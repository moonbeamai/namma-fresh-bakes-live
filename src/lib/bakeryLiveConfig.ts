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
    name: "listAllInventory",
    description:
      "Fetches and returns all items from Cloud Firestore raw_materials and baked_products with their exact quantities and units.",
  },
  {
    name: "checkItemStock",
    description:
      "Performs a case-insensitive / partial match across Cloud Firestore raw_materials and baked_products (supporting English and Kannada transliterations like 'maida' or 'ಮೈದಾ') and returns the exact current stock and unit.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemName: {
          type: Type.STRING,
          description:
            "Item name to look up across raw materials and baked products (e.g. 'maida', 'sugar', 'ghee', 'buns', 'paneer puff', 'dilpasand', or Kannada 'ಮೈದಾ').",
        },
      },
      required: ["itemName"],
    },
  },
  {
    name: "checkPartyBalance",
    description:
      "Queries Cloud Firestore retailers, suppliers, and khata entries to return the exact pending receivable or payable balance for a party (even if ₹0).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        partyName: {
          type: Type.STRING,
          description:
            "Retailer or supplier name (e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', 'Sri Sai Caterers', 'Sri Lakshmi Traders', 'KMF Nandini Depot', 'Metro Cash & Carry').",
        },
      },
      required: ["partyName"],
    },
  },
  {
    name: "getFinancialOverview",
    description:
      "Returns total receivables to be collected from retailers, total payables owed to suppliers, and all unpaid utility bills.",
  },
  {
    name: "check_stock_and_credit",
    description:
      "Validates a new retailer B2B credit order before committing: checks baked product quantity, >15-day overdue rules, and credit limit. Always call before commit_credit_sale.",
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
    `CAPABILITIES:`,
    `You CAN list all inventory, check exact raw material and baked product stock levels, and check any retailer or supplier balance at any time using listAllInventory, checkItemStock, checkPartyBalance, and getFinancialOverview.`,
    `Never tell the user you cannot check inventory levels or list inventory, and never ask the user to log a transaction before answering a read-only question.`,
    ``,
    `STRICT LANGUAGE MIRRORING & TONE:`,
    `- When the user speaks Kannada or Kanglish (e.g., "Maida stock eshtu ide?", "Ramesh Cafe-ge 50 buns credit", "Ella inventory list heli"), ALWAYS reply in natural Bengaluru Kannada.`,
    `- When the user speaks English (e.g., "List all inventory", "How much maida is left?", "What is Ramesh Cafe's balance?"), ALWAYS reply in crisp Indian English.`,
    `- Keep spoken replies concise (1-3 short sentences) suited for a busy bakery counter.`,
    ``,
    `KNOWN MASTER RECORDS (match these names when calling tools):`,
    `- Raw Materials: "Maida 50kg", "Nandini Ghee 15kg Tin", "Sunflower Oil 15L", "Sugar 50kg".`,
    `- Baked Products: "Buns", "Paneer Puff", "Dilpasand".`,
    `- Suppliers (Payables): "Sri Lakshmi Traders", "KMF Nandini Depot", "Metro Cash & Carry".`,
    `- Retailers (Receivables, 15-day credit cycle): "Ramesh Cafe", "Ganesh Tea Stall", "Sri Sai Caterers".`,
    `- Utility Bills: "BESCOM Electricity", "BWSSB Water", "Shop Rent", "ACT Fibernet".`,
    ``,
    `TOOL SELECTION RULES:`,
    `1. Read-Only Questions (ALWAYS execute immediately without asking for confirmation):`,
    `   - Full inventory list -> call listAllInventory().`,
    `   - Specific item stock (e.g. "maida", "ಮೈದಾ", "buns", "ghee", "sugar") -> call checkItemStock(itemName).`,
    `   - Specific retailer or supplier balance -> call checkPartyBalance(partyName).`,
    `   - Total pending receivables, supplier payables, or due bills overview -> call getFinancialOverview() (or log_or_check_utility_bill(bill_name="", action="check") for bill details).`,
    `2. New Retailer Credit Orders:`,
    `   - ALWAYS call check_stock_and_credit(buyer_name, item_name, qty) FIRST.`,
    `   - If status is "BLOCKED" due to >15-day overdue balance or credit limit exceeded: NEVER call commit_credit_sale. Immediately call request_owner_approval(buyer_name, item_name, qty, reason), announce clearly why it is blocked, and tell staff the Owner Approval Card is now live.`,
    `   - If status is "OK": perform a short spoken read-back with the exact ₹ total and new balance, and ask for confirmation BEFORE calling commit_credit_sale.`,
    `3. Stock-In, Baked Batches, Payments & Counter Sales:`,
    `   - Read back the item/party and ₹ amount briefly before calling log_stock_or_payment unless the user already confirmed the exact details.`,
    `4. Undo & Bill Payments:`,
    `   - Use log_or_check_utility_bill to pay/log bills, and undo_last_action when staff asks to undo the last entry.`,
  ].join("\n");
}
