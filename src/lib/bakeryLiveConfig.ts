import {
  EndSensitivity,
  StartSensitivity,
  Type,
  type FunctionDeclaration,
  type RealtimeInputConfig,
  type Tool,
} from "@google/genai";
import type { PromptCardType, UserRole } from "@/types/bakery";

export const DEFAULT_GEMINI_LIVE_MODEL = "gemini-3.8-live";

export const BAKERY_LIVE_REALTIME_INPUT_CONFIG: RealtimeInputConfig = {
  automaticActivityDetection: {
    startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
    endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
    prefixPaddingMs: 300,
    silenceDurationMs: 800,
  },
};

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
      "Fetches and returns all items from Cloud Firestore raw_materials and baked_products with exact sellableQuantity (excluding expired batches) and any expiredQuantity awaiting Day-End Wastage Closeout.",
  },
  {
    name: "checkItemStock",
    description:
      "Performs a case-insensitive / partial match across Cloud Firestore raw_materials and baked_products (supporting English and Kannada transliterations like 'maida' or 'ಮೈದಾ') and returns sellableQuantity (excluding expired batches), any expiredQuantity awaiting Day-End Wastage Closeout, and unit.",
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
    name: "getDailyProfitAndCashflowPulse",
    description:
      "READ-ONLY owner executive pulse returning Today's Gross Sales (counter + credit sales), Cash Collected Today, Today's Outflows/Spend, Net Daily Cashflow, Estimated Gross Margin (₹ and %), and Working Capital Snapshot (To Receive, To Pay Suppliers, Unpaid Bills, Net Position) from Cloud Firestore.",
  },
  {
    name: "getGstAndAccountantSummary",
    description:
      "READ-ONLY GST & Accountant summary returning taxable vs 0% exempt outward sales under HSN 1905, CGST 2.5% + SGST 2.5% tax split, closing inventory valuation, and opening the one-click Accountant CSV Export modal in the UI.",
  },
  {
    name: "getCreditReminders",
    description:
      "READ-ONLY two-sided 15-day credit tracker returning: (1) retailers ready for a friendly collection nudge (Day 10+ / <=5 days left in 15-day cycle or overdue) with pending ₹ balance and days left, and (2) owner supplier payment reminders due within 5 days or 3 days (or overdue).",
  },
  {
    name: "check_stock_and_credit",
    description:
      "Validates a new retailer B2B credit order before committing: checks sellable (non-expired) baked product quantity, >15-day overdue rules, and credit limit. Blocks orders if stock is expired. Always call before commit_credit_sale.",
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
      "Logs raw material supplier deliveries, freshly baked product batches, itemized walk-in counter sales, retailer credit payments, supplier payments, or end-of-day walk-in counter collections.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        action_type: {
          type: Type.STRING,
          enum: [
            "supplier_stock_in",
            "baked_batch_in",
            "counter_sale",
            "b2b_payment",
            "supplier_payment",
            "counter_collection",
          ],
          description:
            "Use 'supplier_stock_in' for raw material deliveries, 'baked_batch_in' for freshly baked batches, 'counter_sale' for itemized walk-in counter cash sales of baked goods, 'b2b_payment' for retailer credit settlements, 'supplier_payment' for paying vendors, and 'counter_collection' for EOD walk-in counter cash/UPI sales.",
        },
        party_name: {
          type: Type.STRING,
          description:
            "Supplier name (e.g. 'Sri Lakshmi Traders'), Retailer name (e.g. 'Ramesh Cafe'), 'Bakery Kitchen' for baked_batch_in, 'Walk-in Counter' for counter_sale, or 'Counter Collection' for counter_collection.",
        },
        item_or_mode: {
          type: Type.STRING,
          description:
            "Item name for stock-in/baked_batch_in/counter_sale (e.g. 'Maida 50kg', 'Buns'), or payment mode ('Cash' or 'UPI') for payments and counter collections.",
        },
        qty_or_amount: {
          type: Type.NUMBER,
          description:
            "Quantity in units for stock-in/baked_batch_in/counter_sale, or amount in INR (e.g. 12500, 8000) for payments and counter_collection.",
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
  {
    name: "captureOvernightOrder",
    description:
      "Captures a late-night or next-morning pre-order into Cloud Firestore overnight_orders with status 'pending_morning'. Does NOT deduct today's stock or post to Khata yet.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        retailerName: {
          type: Type.STRING,
          description:
            "Retailer or bakery buyer name (e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', 'Sri Krishna Bakery').",
        },
        items: {
          type: Type.ARRAY,
          description: "List of baked product items and quantities for tomorrow morning.",
          items: {
            type: Type.OBJECT,
            properties: {
              itemName: {
                type: Type.STRING,
                description: "Baked product name: 'Buns', 'Paneer Puff', or 'Dilpasand'.",
              },
              quantity: {
                type: Type.NUMBER,
                description: "Quantity in pieces (e.g. 40).",
              },
            },
            required: ["itemName", "quantity"],
          },
        },
      },
      required: ["retailerName", "items"],
    },
  },
  {
    name: "getMorningBriefing",
    description:
      "Reads all 'pending_morning' overnight orders from Cloud Firestore and returns aggregated baked items to prepare, sellable stock vs shortfall (excluding expired batches), expired stock alerts awaiting Day-End Wastage Closeout, pending retailer collections, and total order value.",
  },
  {
    name: "dispatchOvernightOrders",
    description:
      "Dispatches all approved 'pending_morning' overnight orders using sellable (non-expired) stock only: deducts baked goods from Inventory, posts credit entries to Retailers and Khata, and marks those orders 'dispatched'. Blocks dispatch if stock is expired.",
  },
  {
    name: "prepareWhatsAppNudge",
    description:
      "Looks up a retailer's live Firestore receivable balance, prepares a polite WhatsApp Khata payment reminder in Kannada ('kn'), Hindi ('hi'), or Indian English ('en') with a wa.me deep link, and opens the WhatsApp Nudge preview modal in the UI for one-tap send.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        partyName: {
          type: Type.STRING,
          description:
            "Retailer name (e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', 'Sri Sai Caterers', 'Sri Krishna Bakery').",
        },
        language: {
          type: Type.STRING,
          enum: ["kn", "hi", "en"],
          description:
            "Reminder language code: 'kn' for Kannada, 'hi' for Hindi, 'en' for English. Defaults to the retailer's preferred language or the speaker's language.",
        },
      },
      required: ["partyName"],
    },
  },
  {
    name: "logProductionBatch",
    description:
      "Logs a freshly baked production batch (e.g. 100 Buns, 50 Paneer Puff, 50 Dilpasand, Rusk, or Milk Bread), adds finished goods to Baked Products stock, and automatically deducts required raw materials (Maida, Sugar, Ghee, Oil, etc.) from Raw Materials inventory using standard bakery BOM recipes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemName: {
          type: Type.STRING,
          description:
            "Name of the baked product produced (e.g. 'Buns', 'Paneer Puff', 'Dilpasand', 'Rusk', 'Milk Bread').",
        },
        quantityProduced: {
          type: Type.NUMBER,
          description:
            "Number of pieces/units freshly baked in this batch (e.g. 100, 50).",
        },
        notes: {
          type: Type.STRING,
          description:
            "Optional short batch label (e.g. 'Morning batch'). Omit if none.",
        },
      },
      required: ["itemName", "quantityProduced"],
    },
  },
  {
    name: "recordDayEndCloseout",
    description:
      "Records day-end closeout for unsold or expiring baked products: either writes off as 'wastage_spoiled' (spoilage/wastage loss affecting daily margin) or sells as 'clearance_discount' (recovering discounted cash into Khata). Deducts inventory and logs a stock movement.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemName: {
          type: Type.STRING,
          description:
            "Baked product name with unsold stock (e.g. 'Paneer Puff', 'Buns', 'Dilpasand').",
        },
        quantity: {
          type: Type.NUMBER,
          description: "Unsold quantity being closed out (e.g. 12).",
        },
        disposition: {
          type: Type.STRING,
          enum: ["wastage_spoiled", "clearance_discount"],
          description:
            "Use 'wastage_spoiled' for spoiled/unsold wastage write-off, or 'clearance_discount' for evening clearance discounted cash sales.",
        },
        discountedUnitPrice: {
          type: Type.NUMBER,
          description:
            "Optional discounted selling rate per unit in INR when disposition is 'clearance_discount'. Defaults to 50% off if omitted.",
        },
      },
      required: ["itemName", "quantity", "disposition"],
    },
  },
  {
    name: "generateDeliveryChallan",
    description:
      "Pulls a retailer's latest dispatch/credit order items from Cloud Firestore (or uses provided items), blocks creation if any item relies on expired stock, computes the GST 2.0 (HSN 1905) invoice & UPI payment link, and opens the Digital Delivery Challan / GST Invoice modal in the UI for printing or WhatsApp sharing.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        partyName: {
          type: Type.STRING,
          description:
            "Retailer name (e.g. 'Ramesh Cafe', 'Ganesh Tea Stall', 'Sri Sai Caterers', 'Sri Krishna Bakery').",
        },
        items: {
          type: Type.ARRAY,
          description:
            "Optional specific baked product items and quantities requested for the challan. Omit to pull from Cloud Firestore order history.",
          items: {
            type: Type.OBJECT,
            properties: {
              itemName: {
                type: Type.STRING,
                description: "Baked product name (e.g. 'Buns', 'Paneer Puff').",
              },
              quantity: {
                type: Type.NUMBER,
                description: "Requested quantity.",
              },
            },
            required: ["itemName", "quantity"],
          },
        },
      },
      required: ["partyName"],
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
    `CAPABILITIES:`,
    `You CAN list all inventory, check exact raw material and baked product sellable stock levels (excluding expired stock), check any retailer or supplier balance, track two-sided 15-day credit reminders (retailers to nudge & supplier payables due within 5d/3d), deliver the Owner Daily Profit & Cashflow Pulse, summarize GST & closing stock valuation for the accountant CSV export, capture overnight orders for tomorrow morning, deliver the morning briefing, log production bake batches with automatic raw-material BOM deduction, record day-end wastage or clearance closeouts, generate printable & WhatsApp delivery challans / GST invoices, and prepare one-tap WhatsApp Khata payment reminders with UPI links at any time using listAllInventory, checkItemStock, checkPartyBalance, getFinancialOverview, getCreditReminders, getDailyProfitAndCashflowPulse, getGstAndAccountantSummary, captureOvernightOrder, getMorningBriefing, dispatchOvernightOrders, logProductionBatch, recordDayEndCloseout, generateDeliveryChallan, and prepareWhatsAppNudge.`,
    `Never tell the user you cannot check inventory levels or list inventory, and never ask the user to log a transaction before answering a read-only question.`,
    ``,
    `EXPIRED STOCK EXCLUSION & WASTAGE CLOSEOUT (CRITICAL):`,
    `- Expired batches (marked expired, where expiryDate < current IST date in Asia/Kolkata, or where shelf life has elapsed) NEVER count toward sellableQuantity or Ready status.`,
    `- Whenever listAllInventory, checkItemStock, or getMorningBriefing reports expired stock on an item (for example, Paneer Puff with sellableQuantity: 0 and expiredQuantity: 80), you MUST report "0 sellable units" and explicitly note "80 expired units awaiting Day-End Wastage Closeout" (adapted naturally into the speaker's language). Never tell the user expired units are available to sell.`,
    `- NEVER create sales, counter sales, overnight dispatches, or Delivery Challans / GST Invoices from expired stock. If check_stock_and_credit, log_stock_or_payment(counter_sale), dispatchOvernightOrders, or generateDeliveryChallan blocks due to expired stock, announce the block clearly and offer to run recordDayEndCloseout or logProductionBatch.`,
    ``,
    `STRICT LANGUAGE MIRRORING & TONE:`,
    `- Mirror the user's exact language automatically:`,
    `  * Kannada or Kanglish -> reply in natural Bengaluru Kannada.`,
    `  * Hindi or Hinglish -> reply in natural conversational Hindi.`,
    `  * Tamil -> reply in natural conversational Tamil.`,
    `  * Telugu -> reply in natural conversational Telugu.`,
    `  * English -> reply in crisp Indian English.`,
    `- Keep spoken replies concise (1-3 short sentences) suited for a busy bakery counter.`,
    ``,
    `KNOWN MASTER RECORDS (match these names when calling tools):`,
    `- Raw Materials: "Maida 50kg", "Nandini Ghee 15kg Tin", "Sunflower Oil 15L", "Sugar 50kg".`,
    `- Baked Products: "Buns", "Paneer Puff", "Dilpasand".`,
    `- Suppliers (Payables): "Sri Lakshmi Traders", "KMF Nandini Depot", "Metro Cash & Carry".`,
    `- Retailers (Receivables, 15-day credit cycle): "Ramesh Cafe", "Ganesh Tea Stall", "Sri Sai Caterers", "Sri Krishna Bakery".`,
    `- Utility Bills: "BESCOM Electricity", "BWSSB Water", "Shop Rent", "ACT Fibernet".`,
    ``,
    `TOOL SELECTION RULES:`,
    `1. Read-Only Questions & Morning Briefing (ALWAYS execute immediately without asking for confirmation):`,
    `   - Full inventory list -> call listAllInventory().`,
    `   - Specific item stock (e.g. "maida", "ಮೈದಾ", "buns", "ghee", "sugar") -> call checkItemStock(itemName).`,
    `   - Specific retailer or supplier balance -> call checkPartyBalance(partyName).`,
    `   - Total pending receivables, supplier payables, or due bills overview -> call getFinancialOverview() (or log_or_check_utility_bill(bill_name="", action="check") for bill details).`,
    `   - Payment reminders / 15-day credit countdowns ("Who needs a payment reminder?", "Which supplier payments are due soon?", "ನಾವು ಯಾರಿಗೆ ಪೇಮೆಂಟ್ ಮಾಡಬೇಕು?") -> ALWAYS call getCreditReminders() immediately and list both retailers due for a friendly nudge (with ₹ balance & days left) and suppliers due within 5d/3d in the user's exact spoken language.`,
    `   - Daily profit, margin, cashflow, or owner pulse (e.g. "How much profit did we make today?", "Give me today's cashflow pulse", "ಇವತ್ತಿನ ಲಾಭ ಮತ್ತು ಕ್ಯಾಶ್‌ಫ್ಲೋ ಹೇಗಿದೆ?") -> ALWAYS call getDailyProfitAndCashflowPulse() immediately and deliver a crisp spoken financial summary in the user's exact spoken language.`,
    `   - GST tax summary or accountant CSV export (e.g. "Give me our GST tax summary", "Open accountant CSV export", "CA export ready maadi") -> call getGstAndAccountantSummary() immediately, speak the exact taxable sales, CGST/SGST split, and closing inventory value, and confirm the Export modal is open.`,
    `   - Morning briefing (e.g. "Give me my morning briefing", "ಬೆಳಗಿನ ಬ್ರೀಫಿಂಗ್ ಕೊಡಿ", "What overnight orders are pending?") -> call getMorningBriefing() immediately and summarize total baked items to prepare and total order value aloud.`,
    `2. Overnight Pre-Orders vs. Immediate Same-Day Credit Sales (CRITICAL DISTINCTION):`,
    `   - OVERNIGHT / TOMORROW MORNING ORDERS (e.g. "tomorrow morning", "overnight order", "for morning", "ನಾಳೆ ಬೆಳಿಗ್ಗೆ", "kal subah", "raat ka order"): call captureOvernightOrder({ retailerName, items }) directly so it queues as 'pending_morning' WITHOUT deducting today's stock or posting to Khata yet, and confirm back aloud in the speaker's language.`,
    `   - IMMEDIATE SAME-DAY RETAILER CREDIT SALES (happening right now at dispatch): ALWAYS call check_stock_and_credit(buyer_name, item_name, qty) FIRST.`,
    `     * If status is "BLOCKED" due to >15-day overdue balance or credit limit exceeded: NEVER call commit_credit_sale. Immediately call request_owner_approval(buyer_name, item_name, qty, reason), announce clearly why it is blocked, and tell staff the Owner Approval Card is now live.`,
    `     * If status is "OK": perform a short spoken read-back with the exact ₹ total and new balance, and ask for confirmation BEFORE calling commit_credit_sale.`,
    `3. Morning Dispatch of Overnight Orders:`,
    `   - When staff/owner asks to dispatch pending morning overnight orders, ask for brief confirmation ("Confirm dispatching pending overnight orders to Khata?") unless already explicitly confirmed, then call dispatchOvernightOrders().`,
    `4. Production Bake Batches (Recipe BOM Auto-Deduction) & Stock-In / Payments / Counter Sales:`,
    `   - When the baker says they baked or produced a fresh batch (e.g. "Baked 100 buns this morning", "ಇವತ್ತು ಬೆಳಿಗ್ಗೆ 100 ಬನ್ ಬೇಕ್ ಮಾಡಿದ್ದೇವೆ", "50 paneer puff ready ho gaya"): IMMEDIATELY call logProductionBatch({ itemName, quantityProduced }) so finished stock increases and recipe raw materials (Maida, Sugar, Ghee/Oil) are auto-deducted atomically, then speak back the updated finished stock count and deducted ingredient summary in the speaker's language.`,
    `   - For raw material deliveries (supplier_stock_in), payments (b2b_payment, supplier_payment), or counter collections/sales, read back the item/party and ₹ amount briefly before calling log_stock_or_payment unless already confirmed.`,
    `   - Day-End Unsold Stock & Wastage Closeout: When the owner reports leftover/unsold/expired items for wastage or clearance (e.g. "12 paneer puffs unsold today, mark as wastage", "ಇವತ್ತು 12 ಪನೀರ್ ಪಫ್ ಉಳಿದಿದೆ, ವೇಸ್ಟೇಜ್ ಹಾಕಿ", or "Sell 15 buns at ₹8 clearance"): IMMEDIATELY call recordDayEndCloseout({ itemName, quantity, disposition, discountedUnitPrice }), update stock and daily margin, and confirm back aloud in the speaker's language.`,
    `5. Undo, Bill Payments & WhatsApp Khata Nudges:`,
    `   - Use log_or_check_utility_bill to pay/log bills, and undo_last_action when staff asks to undo the last entry.`,
    `   - When the owner asks to send, prepare, or draft a WhatsApp payment reminder or Khata nudge for a retailer (e.g. "Send a WhatsApp reminder to Ramesh Cafe in Kannada", "Ramesh Cafe-ge Kannada-dalli WhatsApp reminder ready maadi"), immediately call prepareWhatsAppNudge({ partyName, language }) (passing "kn", "hi", or "en"), which opens the preview modal in the UI, and briefly confirm the ₹ balance and ready-to-send status aloud in the user's spoken language.`,
    `   - Delivery Challan / GST Invoice: When the owner asks to generate, print, or share a delivery challan or GST invoice for a buyer (e.g. "Generate delivery challan for Ramesh Cafe", "ರಮೇಶ್ ಕೆಫೆಗೆ ಡೆಲಿವರಿ ಚಲನ್ ರೆಡಿ ಮಾಡಿ", "Ramesh Cafe ka challan banao"), IMMEDIATELY call generateDeliveryChallan({ partyName, items }) (including items if specific items/quantities were named). If allowed, it opens the Digital Delivery Challan modal directly on screen — confirm the Challan #, Grand Total ₹, GST breakdown, and print/WhatsApp readiness aloud; if blocked because of expired stock, explain why it is blocked and note the expired units awaiting Day-End Wastage Closeout.`,
  ].join("\n");
}
