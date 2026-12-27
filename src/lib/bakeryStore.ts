import { promises as fs } from "fs";
import path from "path";
import type { DocumentReference, Firestore, WriteBatch } from "firebase-admin/firestore";
import { getFirestoreClient, getStorageBackend, type StorageBackend } from "@/lib/firestore";
import {
  buildWhatsAppKhataNudge,
  type BuildWhatsAppKhataNudgeInput,
  type NudgeLanguage,
  type WhatsAppKhataNudgeResult,
} from "@/lib/whatsappNudge";
import {
  computeDailyProfitAndCashflowPulse,
  formatIstBusinessDate,
  formatIstHeaderClock,
  getIstDateKey,
  type DailyProfitAndCashflowPulse,
  type DailyWorkingCapitalSnapshot,
} from "@/lib/dailyPulse";
import {
  computeGstAndAccountantSummary,
  type GstAndAccountantSummary,
} from "@/lib/accountingExport";
import {
  computeAllCreditReminders,
  computeCreditCountdown,
  DEFAULT_BAKERY_UPI_ID,
  DEFAULT_CREDIT_PERIOD_DAYS,
  type AllCreditRemindersSummary,
  type CreditBadgeTone,
  type CreditCountdownMetrics,
  type CreditCountdownStatus,
  type RetailerCreditReminderItem,
  type SupplierCreditReminderItem,
} from "@/lib/creditReminders";
import {
  calculateBatchIngredients,
  computeBakedProductStock,
  estimateBatchUnitCost,
  findBakeryRecipe,
  getDefaultShelfLifeHours,
  isBatchExpired,
  roundQty3,
  validateDeliveryChallanItems,
  type BakedProductBatch,
  type BakedStockBreakdown,
  type BatchIngredientCalculationLine,
  type BatchIngredientsResult,
  type BatchUnitCostEstimate,
} from "@/lib/bakeryRecipes";
import {
  buildDeliveryChallanData,
  extractChallanItemsForParty,
  type DeliveryChallanData,
  type DeliveryChallanLineComputed,
  type DeliveryChallanLineInput,
} from "@/lib/deliveryChallan";

export {
  buildDeliveryChallanData,
  buildWhatsAppKhataNudge,
  calculateBatchIngredients,
  computeAllCreditReminders,
  computeBakedProductStock,
  computeCreditCountdown,
  computeDailyProfitAndCashflowPulse,
  computeGstAndAccountantSummary,
  DEFAULT_BAKERY_UPI_ID,
  DEFAULT_CREDIT_PERIOD_DAYS,
  estimateBatchUnitCost,
  formatIstBusinessDate,
  formatIstHeaderClock,
  getIstDateKey,
  validateDeliveryChallanItems,
  type AllCreditRemindersSummary,
  type BakedProductBatch,
  type BakedStockBreakdown,
  type BatchIngredientCalculationLine,
  type BatchIngredientsResult,
  type BatchUnitCostEstimate,
  type BuildWhatsAppKhataNudgeInput,
  type CreditBadgeTone,
  type CreditCountdownMetrics,
  type CreditCountdownStatus,
  type DailyProfitAndCashflowPulse,
  type DailyWorkingCapitalSnapshot,
  type DeliveryChallanData,
  type DeliveryChallanLineComputed,
  type DeliveryChallanLineInput,
  type GstAndAccountantSummary,
  type NudgeLanguage,
  type RetailerCreditReminderItem,
  type SupplierCreditReminderItem,
  type WhatsAppKhataNudgeResult,
};

export type RawMaterialUnit = "bag" | "tin" | "kg";
export type BakedProductUnit = "pcs" | "box" | "kg";

export interface RawMaterialItem {
  item_id: string;
  name: string;
  unit: RawMaterialUnit;
  qty_in_stock: number;
  purchase_cost_inr: number;
  low_stock_threshold: number;
  preferred_supplier: string;
}

export interface BakedProductItem {
  item_id: string;
  name: string;
  unit: BakedProductUnit;
  qty_in_stock: number;
  selling_price_inr: number;
  batch_trigger_threshold: number;
  shelfLifeHours?: number;
  lastBakedAt?: string;
  expiryDate?: string;
  expiresAt?: string;
  status?: string;
  expired?: boolean;
  isExpired?: boolean;
  batches?: BakedProductBatch[];
}

export type WastageDisposition = "wastage_spoiled" | "clearance_discount";

export interface WastageEntry {
  id: string;
  dateIst: string;
  timestamp: string;
  itemName: string;
  quantity: number;
  unit: string;
  disposition: WastageDisposition;
  recoveredAmountInr: number;
  estimatedCostLossInr: number;
  notes: string;
}

export interface Supplier {
  supplier_id: string;
  name: string;
  items_supplied: string;
  phone: string;
  pending_payable_inr: number;
  creditPeriodDays?: number;
  creditStartDate?: string;
}

export interface Retailer {
  buyer_id: string;
  name: string;
  credit_limit_inr: number;
  credit_cycle_days: number;
  current_balance_inr: number;
  oldest_unpaid_date: string;
  phone?: string;
  preferredLanguage?: NudgeLanguage;
  creditPeriodDays?: number;
  creditStartDate?: string;
}

export type KhataDirection = "in" | "out";
export type KhataCategory =
  | "retailer_payment"
  | "counter_collection"
  | "supplier_payment"
  | "retailer_credit_sale"
  | "utility_payment"
  | "expense_slip";
export type KhataPaymentMode = "Cash" | "UPI" | "Credit";
export type KhataStatus = "committed" | "undone";

export interface KhataEntry {
  txn_id: string;
  direction: KhataDirection;
  category: KhataCategory;
  party_name: string;
  description: string;
  amount_inr: number;
  payment_mode: KhataPaymentMode;
  status: KhataStatus;
  created_at: string;
}

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface ApprovalRequest {
  request_id: string;
  buyer_name: string;
  item_name: string;
  qty: number;
  amount_inr: number;
  reason: string;
  status: ApprovalStatus;
  created_at: string;
}

export type UtilityBillStatus = "paid" | "due";

export interface UtilityBill {
  bill_id: string;
  name: string;
  amount_inr: number;
  due_date: string;
  status: UtilityBillStatus;
}

export interface OvernightOrderItem {
  itemName: string;
  quantity: number;
  unit: BakedProductUnit;
  unitPrice: number;
}

export type OvernightOrderSource = "voice" | "desk";
export type OvernightOrderStatus = "pending_morning" | "dispatched";

export interface OvernightOrder {
  id: string;
  retailerName: string;
  items: OvernightOrderItem[];
  totalAmount: number;
  language: string;
  source: OvernightOrderSource;
  status: OvernightOrderStatus;
  createdAt: string;
}

export type ScannedBillDocType =
  | "supplier_challan"
  | "utility_bill"
  | "expense_slip";

export type ScannedItemInventoryCategory =
  | "raw_material"
  | "baked_product"
  | "non_inventory";

export interface ScannedBillLineItem {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  inventoryCategory: ScannedItemInventoryCategory;
}

export interface ScannedBillExtraction {
  documentType: ScannedBillDocType;
  partyOrBillerName: string;
  billDate: string;
  items: ScannedBillLineItem[];
  totalAmountInr: number;
  confidenceNotes: string;
}

export interface ScannedRawDelta {
  item_id: string;
  qty_added: number;
  created_new: boolean;
}

export type StockMovementCategory = "raw_material" | "baked_product";
export type StockMovementDirection = "IN" | "OUT";
export type StockMovementChannel =
  | "Counter Sale"
  | "Retailer Credit Dispatch"
  | "Overnight Order Dispatch"
  | "Supplier Restock"
  | "Scanned Bill Restock"
  | "Production Batch"
  | "Production Batch Consumption"
  | "Day-End Wastage"
  | "Day-End Clearance Sale"
  | "Manual Adjustment";

export interface StockMovement {
  id: string;
  dateIst: string;
  timestamp: string;
  category: StockMovementCategory;
  direction: StockMovementDirection;
  channel: StockMovementChannel;
  partyName: string;
  itemName: string;
  quantity: number;
  unit: string;
  amountInr: number;
}

export interface ProductionRawDelta {
  item_id: string;
  qty_deducted: number;
}

export interface UndoRecord {
  undo_id: string;
  kind:
    | "retailer_credit_sale"
    | "supplier_stock_in"
    | "baked_batch_in"
    | "production_batch"
    | "day_end_closeout"
    | "supplier_payment"
    | "b2b_payment"
    | "counter_collection"
    | "counter_sale"
    | "utility_payment"
    | "scanned_supplier_challan"
    | "scanned_utility_bill"
    | "scanned_expense_slip";
  summary: string;
  txn_id?: string;
  item_id?: string;
  qty?: number;
  buyer_id?: string;
  supplier_id?: string;
  bill_id?: string;
  amount_inr?: number;
  prev_oldest_unpaid_date?: string;
  prev_credit_start_date?: string;
  prev_bill_status?: UtilityBillStatus;
  prev_bill_amount_inr?: number;
  scanned_raw_deltas?: ScannedRawDelta[];
  production_raw_deltas?: ProductionRawDelta[];
  baked_item_created_new?: boolean;
  wastage_id?: string;
  supplier_created_new?: boolean;
  bill_created_new?: boolean;
  movement_ids?: string[];
  prev_batches?: BakedProductBatch[];
  prev_last_baked_at?: string;
  prev_expired?: boolean;
  prev_status?: string;
  prev_expiry_date?: string;
}

export interface BakeryDatabase {
  raw_materials: RawMaterialItem[];
  baked_products: BakedProductItem[];
  suppliers: Supplier[];
  retailers: Retailer[];
  khata_entries: KhataEntry[];
  approval_queue: ApprovalRequest[];
  utility_bills: UtilityBill[];
  overnight_orders: OvernightOrder[];
  stock_movements: StockMovement[];
  wastage_entries: WastageEntry[];
  bakeryUpiId?: string;
  undo_stack?: UndoRecord[];
}

export { getStorageBackend, type StorageBackend };

const COLLECTIONS = {
  raw_materials: "raw_materials",
  baked_products: "baked_products",
  suppliers: "suppliers",
  retailers: "retailers",
  khata_entries: "khata_entries",
  approval_queue: "approval_queue",
  utility_bills: "utility_bills",
  overnight_orders: "overnight_orders",
  stock_movements: "stock_movements",
  wastage_entries: "wastage_entries",
  meta: "_bakery_meta",
} as const;

const UNDO_META_DOC_ID = "undo_stack";
const SETTINGS_META_DOC_ID = "settings";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "bakery-db.json");

// Simple in-process mutex so concurrent API writes never clobber local JSON or race seeding
let writeQueue: Promise<void> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function createStockMovementRecord(input: {
  id?: string;
  timestamp?: string;
  category: StockMovementCategory;
  direction: StockMovementDirection;
  channel: StockMovementChannel;
  partyName: string;
  itemName: string;
  quantity: number;
  unit: string;
  amountInr: number;
}): StockMovement {
  const timestamp = input.timestamp ?? new Date().toISOString();
  return {
    id:
      input.id ??
      `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dateIst: getIstDateKey(timestamp),
    timestamp,
    category: input.category,
    direction: input.direction,
    channel: input.channel,
    partyName: input.partyName,
    itemName: input.itemName,
    quantity: input.quantity,
    unit: input.unit,
    amountInr: Math.max(0, Math.round(input.amountInr)),
  };
}

function daysFromToday(offsetDays: number): string {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
}

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

function nextFifthOfMonthIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getDate() <= 5 ? now.getMonth() : now.getMonth() + 1;
  const target = new Date(year, month, 5, 10, 0, 0, 0);
  return target.toISOString().slice(0, 10);
}

export function createSeedDatabase(): BakeryDatabase {
  return {
    raw_materials: [
      {
        item_id: "raw_maida_50kg",
        name: "Maida 50kg",
        unit: "bag",
        qty_in_stock: 12,
        purchase_cost_inr: 1850,
        low_stock_threshold: 5,
        preferred_supplier: "Sri Lakshmi Traders",
      },
      {
        item_id: "raw_nandini_ghee_15kg",
        name: "Nandini Ghee 15kg Tin",
        unit: "tin",
        qty_in_stock: 4,
        purchase_cost_inr: 9200,
        low_stock_threshold: 3,
        preferred_supplier: "KMF Nandini Depot",
      },
      {
        item_id: "raw_sunflower_oil_15l",
        name: "Sunflower Oil 15L",
        unit: "tin",
        qty_in_stock: 6,
        purchase_cost_inr: 2100,
        low_stock_threshold: 3,
        preferred_supplier: "Metro Cash & Carry",
      },
      {
        item_id: "raw_sugar_50kg",
        name: "Sugar 50kg",
        unit: "bag",
        qty_in_stock: 8,
        purchase_cost_inr: 2200,
        low_stock_threshold: 4,
        preferred_supplier: "Sri Lakshmi Traders",
      },
    ],
    baked_products: [
      {
        item_id: "baked_buns",
        name: "Buns",
        unit: "pcs",
        qty_in_stock: 120,
        selling_price_inr: 15,
        batch_trigger_threshold: 30,
        shelfLifeHours: 48,
        lastBakedAt: hoursAgoIso(12),
      },
      {
        item_id: "baked_paneer_puff",
        name: "Paneer Puff",
        unit: "pcs",
        qty_in_stock: 80,
        selling_price_inr: 25,
        batch_trigger_threshold: 20,
        shelfLifeHours: 24,
        lastBakedAt: hoursAgoIso(20),
      },
      {
        item_id: "baked_dilpasand",
        name: "Dilpasand",
        unit: "pcs",
        qty_in_stock: 45,
        selling_price_inr: 60,
        batch_trigger_threshold: 15,
        shelfLifeHours: 48,
        lastBakedAt: hoursAgoIso(10),
      },
    ],
    suppliers: [
      {
        supplier_id: "sup_lakshmi",
        name: "Sri Lakshmi Traders",
        items_supplied: "Maida & Sugar",
        phone: "+91 98450 11223",
        pending_payable_inr: 18500,
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-10),
      },
      {
        supplier_id: "sup_nandini",
        name: "KMF Nandini Depot",
        items_supplied: "Ghee & Butter",
        phone: "+91 98450 22334",
        pending_payable_inr: 9200,
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-12),
      },
      {
        supplier_id: "sup_metro",
        name: "Metro Cash & Carry",
        items_supplied: "Oil & Packaging",
        phone: "+91 98450 33445",
        pending_payable_inr: 4200,
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-5),
      },
    ],
    retailers: [
      {
        buyer_id: "buy_ramesh_cafe",
        name: "Ramesh Cafe",
        credit_limit_inr: 10000,
        credit_cycle_days: 15,
        current_balance_inr: 4200,
        oldest_unpaid_date: daysFromToday(-10),
        phone: "+91 98450 44112",
        preferredLanguage: "kn",
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-10),
      },
      {
        buyer_id: "buy_ganesh_tea",
        name: "Ganesh Tea Stall",
        credit_limit_inr: 5000,
        credit_cycle_days: 15,
        current_balance_inr: 1200,
        oldest_unpaid_date: daysFromToday(-5),
        phone: "+91 98450 55223",
        preferredLanguage: "kn",
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-5),
      },
      {
        buyer_id: "buy_sri_sai",
        name: "Sri Sai Caterers",
        credit_limit_inr: 15000,
        credit_cycle_days: 15,
        current_balance_inr: 6500,
        oldest_unpaid_date: daysFromToday(-12),
        phone: "+91 98450 66334",
        preferredLanguage: "en",
        creditPeriodDays: 15,
        creditStartDate: daysFromToday(-12),
      },
      {
        buyer_id: "buy_sri_krishna",
        name: "Sri Krishna Bakery",
        credit_limit_inr: 10000,
        credit_cycle_days: 15,
        current_balance_inr: 0,
        oldest_unpaid_date: "",
        phone: "+91 98450 77445",
        preferredLanguage: "kn",
        creditPeriodDays: 15,
        creditStartDate: "",
      },
    ],
    khata_entries: [
      {
        txn_id: "txn_seed_001",
        direction: "out",
        category: "retailer_credit_sale",
        party_name: "Ramesh Cafe",
        description: "280 Buns on 15-day credit",
        amount_inr: 4200,
        payment_mode: "Credit",
        status: "committed",
        created_at: daysFromToday(-10),
      },
      {
        txn_id: "txn_seed_002",
        direction: "out",
        category: "supplier_payment",
        party_name: "Sri Lakshmi Traders",
        description: "Supplier payment for 5 bags Maida",
        amount_inr: 9250,
        payment_mode: "UPI",
        status: "committed",
        created_at: daysFromToday(-3),
      },
      {
        txn_id: "txn_seed_003",
        direction: "in",
        category: "retailer_payment",
        party_name: "Ganesh Tea Stall",
        description: "Retailer credit settlement via UPI",
        amount_inr: 2400,
        payment_mode: "UPI",
        status: "committed",
        created_at: daysFromToday(-2),
      },
      {
        txn_id: "txn_seed_004",
        direction: "in",
        category: "counter_collection",
        party_name: "Counter Collection",
        description: "End-of-day walk-in bakery counter sales — Cash & UPI",
        amount_inr: 14600,
        payment_mode: "Cash",
        status: "committed",
        created_at: daysFromToday(-1),
      },
    ],
    approval_queue: [],
    utility_bills: [
      {
        bill_id: "bill_bescom",
        name: "BESCOM Electricity",
        amount_inr: 8400,
        due_date: daysFromToday(4).slice(0, 10),
        status: "due",
      },
      {
        bill_id: "bill_bwssb",
        name: "BWSSB Water",
        amount_inr: 1600,
        due_date: daysFromToday(-7).slice(0, 10),
        status: "paid",
      },
      {
        bill_id: "bill_rent",
        name: "Shop Rent",
        amount_inr: 35000,
        due_date: nextFifthOfMonthIso(),
        status: "due",
      },
      {
        bill_id: "bill_act",
        name: "ACT Fibernet",
        amount_inr: 1199,
        due_date: daysFromToday(-12).slice(0, 10),
        status: "paid",
      },
    ],
    overnight_orders: [
      {
        id: "ov_seed_ramesh",
        retailerName: "Ramesh Cafe",
        items: [
          { itemName: "Buns", quantity: 40, unit: "pcs", unitPrice: 15 },
          { itemName: "Paneer Puff", quantity: 20, unit: "pcs", unitPrice: 25 },
        ],
        totalAmount: 1100,
        language: "kn-IN",
        source: "voice",
        status: "pending_morning",
        createdAt: daysFromToday(-1),
      },
      {
        id: "ov_seed_krishna",
        retailerName: "Sri Krishna Bakery",
        items: [
          { itemName: "Buns", quantity: 30, unit: "pcs", unitPrice: 15 },
          { itemName: "Dilpasand", quantity: 15, unit: "pcs", unitPrice: 60 },
        ],
        totalAmount: 1350,
        language: "en-IN",
        source: "desk",
        status: "pending_morning",
        createdAt: daysFromToday(-1),
      },
    ],
    stock_movements: [
      createStockMovementRecord({
        id: "mov_seed_001",
        timestamp: daysFromToday(-3),
        category: "raw_material",
        direction: "IN",
        channel: "Supplier Restock",
        partyName: "Sri Lakshmi Traders",
        itemName: "Maida 50kg",
        quantity: 5,
        unit: "bag",
        amountInr: 9250,
      }),
      createStockMovementRecord({
        id: "mov_seed_002",
        timestamp: daysFromToday(-2),
        category: "baked_product",
        direction: "OUT",
        channel: "Retailer Credit Dispatch",
        partyName: "Ramesh Cafe",
        itemName: "Buns",
        quantity: 80,
        unit: "pcs",
        amountInr: 1200,
      }),
      createStockMovementRecord({
        id: "mov_seed_003",
        timestamp: daysFromToday(-1),
        category: "baked_product",
        direction: "OUT",
        channel: "Counter Sale",
        partyName: "Walk-in Counter",
        itemName: "Paneer Puff",
        quantity: 60,
        unit: "pcs",
        amountInr: 1500,
      }),
      createStockMovementRecord({
        id: "mov_seed_004",
        timestamp: daysFromToday(0),
        category: "raw_material",
        direction: "IN",
        channel: "Supplier Restock",
        partyName: "KMF Nandini Depot",
        itemName: "Nandini Ghee 15kg Tin",
        quantity: 2,
        unit: "tin",
        amountInr: 18400,
      }),
      createStockMovementRecord({
        id: "mov_seed_005",
        timestamp: daysFromToday(0),
        category: "baked_product",
        direction: "OUT",
        channel: "Counter Sale",
        partyName: "Walk-in Counter",
        itemName: "Buns",
        quantity: 45,
        unit: "pcs",
        amountInr: 675,
      }),
    ],
    wastage_entries: [
      {
        id: "was_seed_001",
        dateIst: getIstDateKey(daysFromToday(0)),
        timestamp: daysFromToday(0),
        itemName: "Paneer Puff",
        quantity: 6,
        unit: "pcs",
        disposition: "wastage_spoiled",
        recoveredAmountInr: 0,
        estimatedCostLossInr: 90,
        notes: "Unsold tray closeout sample",
      },
    ],
    bakeryUpiId: DEFAULT_BAKERY_UPI_ID,
    undo_stack: [],
  };
}

// ============================================================================
// Local JSON Fallback Helpers
// ============================================================================

function isValidDatabase(parsed: unknown): parsed is BakeryDatabase {
  if (!parsed || typeof parsed !== "object") return false;
  const db = parsed as Partial<BakeryDatabase>;
  return (
    Array.isArray(db.raw_materials) &&
    Array.isArray(db.baked_products) &&
    Array.isArray(db.suppliers) &&
    Array.isArray(db.retailers) &&
    Array.isArray(db.khata_entries) &&
    Array.isArray(db.approval_queue) &&
    Array.isArray(db.utility_bills) &&
    Array.isArray(db.overnight_orders)
  );
}

async function ensureLocalDatabaseFile(): Promise<BakeryDatabase> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (isValidDatabase(parsed)) {
      if (!Array.isArray(parsed.stock_movements)) {
        parsed.stock_movements = [];
      }
      if (!Array.isArray(parsed.wastage_entries)) {
        parsed.wastage_entries = [];
      }
      if (!Array.isArray(parsed.undo_stack)) {
        parsed.undo_stack = [];
      }
      if (!parsed.bakeryUpiId) {
        parsed.bakeryUpiId = DEFAULT_BAKERY_UPI_ID;
      }
      return parsed;
    }
  } catch {
    // Missing or unreadable file: seed below
  }
  const seed = createSeedDatabase();
  await fs.writeFile(DB_PATH, JSON.stringify(seed, null, 2), "utf-8");
  return seed;
}

async function writeLocalDatabase(db: BakeryDatabase): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

// ============================================================================
// Cloud Firestore Helpers
// ============================================================================

type BatchOp =
  | { type: "set"; ref: DocumentReference; data: Record<string, unknown> }
  | { type: "delete"; ref: DocumentReference };

async function commitBatchOps(fsDb: Firestore, ops: BatchOp[]): Promise<void> {
  const CHUNK_SIZE = 450;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch: WriteBatch = fsDb.batch();
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === "set") {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

async function seedFirestoreDatabase(fsDb: Firestore): Promise<BakeryDatabase> {
  const seed = createSeedDatabase();

  const [
    rawSnap,
    bakedSnap,
    supSnap,
    retSnap,
    khataSnap,
    appSnap,
    billSnap,
    overnightSnap,
    movementsSnap,
    wastageSnap,
  ] = await Promise.all([
    fsDb.collection(COLLECTIONS.raw_materials).get(),
    fsDb.collection(COLLECTIONS.baked_products).get(),
    fsDb.collection(COLLECTIONS.suppliers).get(),
    fsDb.collection(COLLECTIONS.retailers).get(),
    fsDb.collection(COLLECTIONS.khata_entries).get(),
    fsDb.collection(COLLECTIONS.approval_queue).get(),
    fsDb.collection(COLLECTIONS.utility_bills).get(),
    fsDb.collection(COLLECTIONS.overnight_orders).get(),
    fsDb.collection(COLLECTIONS.stock_movements).get(),
    fsDb.collection(COLLECTIONS.wastage_entries).get(),
  ]);

  const ops: BatchOp[] = [];

  const queueCollectionReset = <T extends object>(
    snap: FirebaseFirestore.QuerySnapshot,
    collectionName: string,
    items: T[],
    getId: (item: T) => string
  ) => {
    const newIds = new Set(items.map(getId));
    for (const doc of snap.docs) {
      if (!newIds.has(doc.id)) {
        ops.push({ type: "delete", ref: doc.ref });
      }
    }
    for (const item of items) {
      ops.push({
        type: "set",
        ref: fsDb.collection(collectionName).doc(getId(item)),
        data: { ...item } as Record<string, unknown>,
      });
    }
  };

  queueCollectionReset(
    rawSnap,
    COLLECTIONS.raw_materials,
    seed.raw_materials,
    (i) => i.item_id
  );
  queueCollectionReset(
    bakedSnap,
    COLLECTIONS.baked_products,
    seed.baked_products,
    (i) => i.item_id
  );
  queueCollectionReset(
    supSnap,
    COLLECTIONS.suppliers,
    seed.suppliers,
    (s) => s.supplier_id
  );
  queueCollectionReset(
    retSnap,
    COLLECTIONS.retailers,
    seed.retailers,
    (r) => r.buyer_id
  );
  queueCollectionReset(
    khataSnap,
    COLLECTIONS.khata_entries,
    seed.khata_entries,
    (k) => k.txn_id
  );
  queueCollectionReset(
    appSnap,
    COLLECTIONS.approval_queue,
    seed.approval_queue,
    (a) => a.request_id
  );
  queueCollectionReset(
    billSnap,
    COLLECTIONS.utility_bills,
    seed.utility_bills,
    (b) => b.bill_id
  );
  queueCollectionReset(
    overnightSnap,
    COLLECTIONS.overnight_orders,
    seed.overnight_orders,
    (o) => o.id
  );
  queueCollectionReset(
    movementsSnap,
    COLLECTIONS.stock_movements,
    seed.stock_movements,
    (m) => m.id
  );
  queueCollectionReset(
    wastageSnap,
    COLLECTIONS.wastage_entries,
    seed.wastage_entries,
    (w) => w.id
  );

  ops.push({
    type: "set",
    ref: fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID),
    data: { records: [] },
  });
  ops.push({
    type: "set",
    ref: fsDb.collection(COLLECTIONS.meta).doc(SETTINGS_META_DOC_ID),
    data: { bakeryUpiId: seed.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID },
  });

  await commitBatchOps(fsDb, ops);
  return seed;
}

const RAW_ORDER = [
  "raw_maida_50kg",
  "raw_nandini_ghee_15kg",
  "raw_sunflower_oil_15l",
  "raw_sugar_50kg",
];
const BAKED_ORDER = ["baked_buns", "baked_paneer_puff", "baked_dilpasand"];
const SUPPLIER_ORDER = ["sup_lakshmi", "sup_nandini", "sup_metro"];
const RETAILER_ORDER = [
  "buy_ramesh_cafe",
  "buy_ganesh_tea",
  "buy_sri_sai",
  "buy_sri_krishna",
];
const BILL_ORDER = ["bill_bescom", "bill_bwssb", "bill_rent", "bill_act"];

function sortByPreferredOrder<T>(
  items: T[],
  order: string[],
  getId: (item: T) => string
): T[] {
  const rank = new Map(order.map((id, idx) => [id, idx]));
  return [...items].sort((a, b) => {
    const ra = rank.get(getId(a)) ?? Number.MAX_SAFE_INTEGER;
    const rb = rank.get(getId(b)) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return getId(a).localeCompare(getId(b));
  });
}

async function readFirestoreDatabase(
  fsDb: Firestore,
  autoSeedIfEmpty = true
): Promise<BakeryDatabase> {
  const [
    rawSnap,
    bakedSnap,
    supSnap,
    retSnap,
    khataSnap,
    appSnap,
    billSnap,
    overnightSnap,
    movementsSnap,
    wastageSnap,
    undoDoc,
    settingsDoc,
  ] = await Promise.all([
    fsDb.collection(COLLECTIONS.raw_materials).get(),
    fsDb.collection(COLLECTIONS.baked_products).get(),
    fsDb.collection(COLLECTIONS.suppliers).get(),
    fsDb.collection(COLLECTIONS.retailers).get(),
    fsDb.collection(COLLECTIONS.khata_entries).get(),
    fsDb.collection(COLLECTIONS.approval_queue).get(),
    fsDb.collection(COLLECTIONS.utility_bills).get(),
    fsDb.collection(COLLECTIONS.overnight_orders).get(),
    fsDb.collection(COLLECTIONS.stock_movements).get(),
    fsDb.collection(COLLECTIONS.wastage_entries).get(),
    fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID).get(),
    fsDb.collection(COLLECTIONS.meta).doc(SETTINGS_META_DOC_ID).get(),
  ]);

  if (
    autoSeedIfEmpty &&
    rawSnap.empty &&
    bakedSnap.empty &&
    supSnap.empty &&
    retSnap.empty &&
    billSnap.empty
  ) {
    return seedFirestoreDatabase(fsDb);
  }

  const raw_materials = sortByPreferredOrder(
    rawSnap.docs.map((d) => d.data() as RawMaterialItem),
    RAW_ORDER,
    (i) => i.item_id
  );
  const baked_products = sortByPreferredOrder(
    bakedSnap.docs.map((d) => d.data() as BakedProductItem),
    BAKED_ORDER,
    (i) => i.item_id
  );
  const suppliers = sortByPreferredOrder(
    supSnap.docs.map((d) => d.data() as Supplier),
    SUPPLIER_ORDER,
    (s) => s.supplier_id
  );
  const retailers = sortByPreferredOrder(
    retSnap.docs.map((d) => d.data() as Retailer),
    RETAILER_ORDER,
    (r) => r.buyer_id
  );
  const khata_entries = khataSnap.docs
    .map((d) => d.data() as KhataEntry)
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  const approval_queue = appSnap.docs
    .map((d) => d.data() as ApprovalRequest)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  const utility_bills = sortByPreferredOrder(
    billSnap.docs.map((d) => d.data() as UtilityBill),
    BILL_ORDER,
    (b) => b.bill_id
  );
  const overnight_orders = overnightSnap.docs
    .map((d) => d.data() as OvernightOrder)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  const stock_movements = movementsSnap.docs
    .map((d) => d.data() as StockMovement)
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  const wastage_entries = wastageSnap.docs
    .map((d) => d.data() as WastageEntry)
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  const undoData = undoDoc.data() as { records?: UndoRecord[] } | undefined;
  const undo_stack = Array.isArray(undoData?.records) ? undoData.records : [];
  const settingsData = settingsDoc.data() as { bakeryUpiId?: string } | undefined;
  const bakeryUpiId = settingsData?.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID;

  return {
    raw_materials,
    baked_products,
    suppliers,
    retailers,
    khata_entries,
    approval_queue,
    utility_bills,
    overnight_orders,
    stock_movements,
    wastage_entries,
    bakeryUpiId,
    undo_stack,
  };
}

// ============================================================================
// Public Store Operations (Firestore primary, Local JSON fallback)
// ============================================================================

export async function getBakeryState(): Promise<BakeryDatabase> {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    if (fsDb) {
      return readFirestoreDatabase(fsDb, true);
    }
    return ensureLocalDatabaseFile();
  });
}

export async function resetBakeryState(): Promise<BakeryDatabase> {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    if (fsDb) {
      return seedFirestoreDatabase(fsDb);
    }
    const seed = createSeedDatabase();
    await writeLocalDatabase(seed);
    return seed;
  });
}

const KANNADA_ALIASES: [RegExp, string][] = [
  [/ಮೈದಾ|ಮೈದ/g, "maida"],
  [/ತುಪ್ಪ|ಘೀ/g, "ghee"],
  [/ಸೂರ್ಯಕಾಂತಿ|ಎಣ್ಣೆ|ಆಯಿಲ್/g, "sunflower oil"],
  [/ಸಕ್ಕರೆ|ಶುಗರ್/g, "sugar"],
  [/ಬನ್ಸ್|ಬನ್/g, "buns"],
  [/ಪನ್ನೀರ್\s*ಪಫ್|ಪಫ್/g, "paneer puff"],
  [/ದಿಲ್\s*ಪಸಂದ್|ದಿಲ್ಪಸಂದ್/g, "dilpasand"],
  [/ರಮೇಶ್|ರಮೇಶ/g, "ramesh"],
  [/ಗಣೇಶ್|ಗಣೇಶ/g, "ganesh"],
  [/ಶ್ರೀ\s*ಸಾಯಿ|ಸಾಯಿ/g, "sri sai"],
  [/ಶ್ರೀ\s*ಕೃಷ್ಣ|ಕೃಷ್ಣ/g, "sri krishna"],
  [/ಶ್ರೀ\s*ಲಕ್ಷ್ಮಿ|ಲಕ್ಷ್ಮಿ/g, "sri lakshmi"],
  [/ನಂದಿನಿ/g, "nandini"],
  [/ಮೆಟ್ರೋ/g, "metro"],
  [/ಬೆಸ್ಕಾಂ/g, "bescom"],
  [/ಬಾಡಿಗೆ|ರೆಂಟ್/g, "shop rent"],
  [/ನೀರು|ಜಲಮಂಡಳಿ/g, "bwssb"],
  [/ಫೈಬರ್|ಇಂಟರ್ನೆಟ್/g, "act fibernet"],
];

function applyKannadaAliases(value: string): string {
  let out = value;
  for (const [pattern, replacement] of KANNADA_ALIASES) {
    out = out.replace(pattern, ` ${replacement} `);
  }
  return out;
}

function normalizeText(value: string): string {
  return applyKannadaAliases(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function singularize(word: string): string {
  if (word.endsWith("s") && word.length > 3) {
    return word.slice(0, -1);
  }
  return word;
}

function findByName<T extends { name: string }>(items: T[], query: string): T | undefined {
  const qNorm = normalizeText(query);
  if (!qNorm) return undefined;
  const qSing = qNorm.split(" ").map(singularize).join(" ");

  return (
    items.find((item) => normalizeText(item.name) === qNorm) ??
    items.find((item) => {
      const n = normalizeText(item.name);
      const nSing = n.split(" ").map(singularize).join(" ");
      return n === qSing || nSing === qSing;
    }) ??
    items.find((item) => {
      const n = normalizeText(item.name);
      return n.includes(qNorm) || qNorm.includes(n) || n.includes(qSing);
    })
  );
}

function findAllByName<T extends { name: string }>(items: T[], query: string): T[] {
  const qNorm = normalizeText(query);
  if (!qNorm) return items;
  const qSing = qNorm.split(" ").map(singularize).join(" ");
  const qTokens = qSing.split(" ").filter(Boolean);

  const exact = items.filter((item) => {
    const n = normalizeText(item.name);
    const nSing = n.split(" ").map(singularize).join(" ");
    return n === qNorm || n === qSing || nSing === qSing;
  });
  if (exact.length > 0) return exact;

  return items.filter((item) => {
    const n = normalizeText(item.name);
    const nSing = n.split(" ").map(singularize).join(" ");
    if (n.includes(qNorm) || qNorm.includes(n) || n.includes(qSing) || nSing.includes(qSing)) {
      return true;
    }
    return qTokens.every((tok) => n.includes(tok) || nSing.includes(tok));
  });
}

function resolveBatchQty(batch: BakedProductBatch): number {
  const num = Number(batch.quantity ?? batch.qty ?? batch.qty_in_stock ?? 0);
  return Number.isFinite(num) && num > 0 ? roundQty3(num) : 0;
}

function setBatchQty(batch: BakedProductBatch, qty: number): BakedProductBatch {
  const rounded = Math.max(0, roundQty3(qty));
  const out: BakedProductBatch = { ...batch, quantity: rounded };
  if ("qty" in out) out.qty = rounded;
  if ("qty_in_stock" in out) out.qty_in_stock = rounded;
  return out;
}

function cloneBatches(batches?: BakedProductBatch[]): BakedProductBatch[] | undefined {
  if (!Array.isArray(batches)) return undefined;
  return batches.map((b) => ({ ...b }));
}

function snapshotItemBatches(item: BakedProductItem, nowMs: number): BakedProductBatch[] {
  const shelfLife =
    item.shelfLifeHours && item.shelfLifeHours > 0
      ? item.shelfLifeHours
      : getDefaultShelfLifeHours(item.name);

  if (Array.isArray(item.batches) && item.batches.length > 0) {
    return item.batches
      .filter((b) => resolveBatchQty(b) > 0)
      .map((b) => {
        const expired = isBatchExpired(b, item.name, nowMs, shelfLife);
        return {
          ...b,
          quantity: resolveBatchQty(b),
          ...(expired ? { expired: true, status: "expired" } : {}),
        };
      });
  }

  if (item.qty_in_stock > 0) {
    const stock = computeBakedProductStock(item, nowMs);
    const bakedMs = item.lastBakedAt ? new Date(item.lastBakedAt).getTime() : NaN;
    const computedExpiresAt =
      item.expiresAt ??
      (!Number.isNaN(bakedMs)
        ? new Date(bakedMs + shelfLife * 3600000).toISOString()
        : undefined);
    const computedExpiryDate =
      item.expiryDate ??
      (computedExpiresAt ? getIstDateKey(computedExpiresAt) : undefined);

    return [
      {
        batchId: `legacy_${item.item_id}`,
        quantity: roundQty3(item.qty_in_stock),
        ...(item.lastBakedAt ? { bakedAt: item.lastBakedAt } : {}),
        ...(computedExpiresAt ? { expiresAt: computedExpiresAt } : {}),
        ...(computedExpiryDate ? { expiryDate: computedExpiryDate } : {}),
        shelfLifeHours: shelfLife,
        status: stock.isFullyExpired ? "expired" : item.status ?? "fresh",
        expired: stock.isFullyExpired,
      },
    ];
  }

  return [];
}

function appendFreshBatchToItem(
  item: BakedProductItem,
  qty: number,
  nowIso: string
): BakedProductItem {
  const nowMs = new Date(nowIso).getTime();
  const shelfLife =
    item.shelfLifeHours && item.shelfLifeHours > 0
      ? item.shelfLifeHours
      : getDefaultShelfLifeHours(item.name);
  const expiresAtIso = new Date(nowMs + shelfLife * 3600000).toISOString();
  const expiryDateIst = getIstDateKey(expiresAtIso);

  const existingStock = computeBakedProductStock(item, nowMs);
  const newBatch: BakedProductBatch = {
    batchId: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    quantity: roundQty3(qty),
    bakedAt: nowIso,
    expiresAt: expiresAtIso,
    expiryDate: expiryDateIst,
    shelfLifeHours: shelfLife,
    status: "fresh",
    expired: false,
  };

  if (existingStock.hasExpiredStock || (Array.isArray(item.batches) && item.batches.length > 0)) {
    const preserved = snapshotItemBatches(item, nowMs);
    const updatedBatches = [...preserved, newBatch];
    return {
      ...item,
      qty_in_stock: roundQty3(item.qty_in_stock + qty),
      shelfLifeHours: shelfLife,
      lastBakedAt: nowIso,
      batches: updatedBatches,
      expired: false,
      isExpired: false,
      status: existingStock.hasExpiredStock ? "partial_expired" : "fresh",
      expiryDate: expiryDateIst,
    };
  }

  return {
    ...item,
    qty_in_stock: roundQty3(item.qty_in_stock + qty),
    shelfLifeHours: shelfLife,
    lastBakedAt: nowIso,
    expiryDate: expiryDateIst,
    status: "fresh",
    expired: false,
    isExpired: false,
  };
}

function deductSellableStockFromItem(
  item: BakedProductItem,
  qty: number,
  nowMs: number
): BakedProductItem {
  const nextQty = Math.max(0, roundQty3(item.qty_in_stock - qty));
  if (!Array.isArray(item.batches) || item.batches.length === 0) {
    return {
      ...item,
      qty_in_stock: nextQty,
    };
  }

  const shelfLife =
    item.shelfLifeHours && item.shelfLifeHours > 0
      ? item.shelfLifeHours
      : getDefaultShelfLifeHours(item.name);
  let remainingToDeduct = qty;
  const nextBatches: BakedProductBatch[] = [];

  for (const batch of item.batches) {
    const bQty = resolveBatchQty(batch);
    if (bQty <= 0) continue;

    if (
      remainingToDeduct > 0 &&
      !isBatchExpired(batch, item.name, nowMs, shelfLife)
    ) {
      const take = Math.min(bQty, remainingToDeduct);
      remainingToDeduct = roundQty3(remainingToDeduct - take);
      const leftover = roundQty3(bQty - take);
      if (leftover > 0) {
        nextBatches.push(setBatchQty(batch, leftover));
      }
    } else {
      nextBatches.push(batch);
    }
  }

  return {
    ...item,
    qty_in_stock: nextQty,
    batches: nextBatches,
  };
}

function deductCloseoutStockFromItem(
  item: BakedProductItem,
  qty: number,
  nowMs: number
): BakedProductItem {
  const nextQty = Math.max(0, roundQty3(item.qty_in_stock - qty));
  if (!Array.isArray(item.batches) || item.batches.length === 0) {
    const stockAfter: BakedProductItem = {
      ...item,
      qty_in_stock: nextQty,
    };
    if (nextQty <= 0) {
      stockAfter.expired = false;
      stockAfter.isExpired = false;
      stockAfter.status = "fresh";
    }
    return stockAfter;
  }

  const shelfLife =
    item.shelfLifeHours && item.shelfLifeHours > 0
      ? item.shelfLifeHours
      : getDefaultShelfLifeHours(item.name);

  let remainingToDeduct = qty;
  const expiredIndices = new Set<number>();
  item.batches.forEach((b, idx) => {
    if (resolveBatchQty(b) > 0 && isBatchExpired(b, item.name, nowMs, shelfLife)) {
      expiredIndices.add(idx);
    }
  });

  const working = item.batches.map((b) => ({ ...b }));

  // Pass 1: Close out expired batches first
  for (let i = 0; i < working.length && remainingToDeduct > 0; i += 1) {
    if (!expiredIndices.has(i)) continue;
    const bQty = resolveBatchQty(working[i]);
    if (bQty <= 0) continue;
    const take = Math.min(bQty, remainingToDeduct);
    remainingToDeduct = roundQty3(remainingToDeduct - take);
    working[i] = setBatchQty(working[i], bQty - take);
  }

  // Pass 2: Any remaining closeout quantity comes from fresh batches
  for (let i = 0; i < working.length && remainingToDeduct > 0; i += 1) {
    const bQty = resolveBatchQty(working[i]);
    if (bQty <= 0) continue;
    const take = Math.min(bQty, remainingToDeduct);
    remainingToDeduct = roundQty3(remainingToDeduct - take);
    working[i] = setBatchQty(working[i], bQty - take);
  }

  const surviving = working.filter((b) => resolveBatchQty(b) > 0);
  const survivingFresh = surviving.find(
    (b) => !isBatchExpired(b, item.name, nowMs, shelfLife)
  );
  const anyExpiredLeft = surviving.some((b) =>
    isBatchExpired(b, item.name, nowMs, shelfLife)
  );

  return {
    ...item,
    qty_in_stock: nextQty,
    batches: surviving,
    ...(survivingFresh?.bakedAt ? { lastBakedAt: survivingFresh.bakedAt } : {}),
    ...(survivingFresh?.expiryDate ? { expiryDate: survivingFresh.expiryDate } : {}),
    ...(!anyExpiredLeft
      ? { expired: false, isExpired: false, status: "fresh" }
      : {}),
  };
}

function buildBakedStockUpdatePayload(updated: BakedProductItem): Record<string, unknown> {
  return {
    qty_in_stock: updated.qty_in_stock,
    ...(updated.shelfLifeHours !== undefined
      ? { shelfLifeHours: updated.shelfLifeHours }
      : {}),
    ...(updated.lastBakedAt !== undefined
      ? { lastBakedAt: updated.lastBakedAt }
      : {}),
    ...(updated.expiryDate !== undefined
      ? { expiryDate: updated.expiryDate }
      : {}),
    ...(updated.status !== undefined ? { status: updated.status } : {}),
    ...(updated.expired !== undefined ? { expired: updated.expired } : {}),
    ...(updated.isExpired !== undefined
      ? { isExpired: updated.isExpired }
      : {}),
    ...(updated.batches !== undefined ? { batches: updated.batches } : {}),
  };
}

export async function getInventoryStatus(itemName?: string) {
  const db = await getBakeryState();
  const nowMs = Date.now();

  const rawItems = db.raw_materials.map((item) => ({
    item_id: item.item_id,
    name: item.name,
    category: "raw_material" as const,
    unit: item.unit,
    qty_in_stock: item.qty_in_stock,
    sellableQuantity: item.qty_in_stock,
    expiredQuantity: 0,
    purchase_cost_inr: item.purchase_cost_inr,
    low_stock_threshold: item.low_stock_threshold,
    preferred_supplier: item.preferred_supplier,
    needs_reorder: item.qty_in_stock <= item.low_stock_threshold,
  }));

  const bakedItems = db.baked_products.map((item) => {
    const stock = computeBakedProductStock(item, nowMs);
    const statusNote = stock.hasExpiredStock
      ? `${stock.sellableQuantity} sellable units; ${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout`
      : `${stock.sellableQuantity} sellable units (fresh & ready to sell)`;

    return {
      item_id: item.item_id,
      name: item.name,
      category: "baked_product" as const,
      unit: item.unit,
      qty_in_stock: stock.sellableQuantity,
      sellableQuantity: stock.sellableQuantity,
      expiredQuantity: stock.expiredQuantity,
      total_qty_in_stock: stock.totalQuantity,
      ready_to_sell: stock.isReadyToSell,
      has_expired_stock: stock.hasExpiredStock,
      is_expired: stock.isFullyExpired,
      closeout_notice: stock.closeoutNotice,
      status_note: statusNote,
      selling_price_inr: item.selling_price_inr,
      batch_trigger_threshold: item.batch_trigger_threshold,
      bake_batch_recommended:
        stock.sellableQuantity <= item.batch_trigger_threshold,
      shelf_life_hours: stock.freshness.shelfLifeHours,
      last_baked_at: item.lastBakedAt ?? null,
    };
  });

  const allItems = [...rawItems, ...bakedItems];
  const query = itemName?.trim() ?? "";

  const buildExpiredAlerts = (list: typeof bakedItems) =>
    list
      .filter((i) => i.expiredQuantity > 0)
      .map(
        (i) =>
          `${i.name}: ${i.sellableQuantity} sellable units (${i.expiredQuantity} expired units awaiting Day-End Wastage Closeout).`
      );

  if (!query) {
    const expiredAlerts = buildExpiredAlerts(bakedItems);
    return {
      matched: true,
      query: null,
      count: allItems.length,
      raw_materials: rawItems,
      baked_products: bakedItems,
      items: allItems,
      expired_alerts: expiredAlerts,
      ...(expiredAlerts.length > 0
        ? { spoken_inventory_note: expiredAlerts.join(" ") }
        : {}),
      state: db,
    };
  }

  const matchedItems = findAllByName(allItems, query);
  const matchedBakedAlerts = matchedItems
    .filter(
      (i): i is (typeof bakedItems)[number] =>
        i.category === "baked_product" && i.expiredQuantity > 0
    )
    .map(
      (i) =>
        `${i.name}: ${i.sellableQuantity} sellable units (${i.expiredQuantity} expired units awaiting Day-End Wastage Closeout).`
    );

  return {
    matched: matchedItems.length > 0,
    query,
    count: matchedItems.length,
    items: matchedItems,
    expired_alerts: matchedBakedAlerts,
    ...(matchedBakedAlerts.length > 0
      ? { spoken_inventory_note: matchedBakedAlerts.join(" ") }
      : {}),
    ...(matchedItems.length === 0
      ? { available_items: allItems.map((i) => i.name) }
      : {}),
    state: db,
  };
}

export async function getPartyBalance(
  partyName?: string,
  role?: "retailer" | "supplier"
) {
  const db = await getBakeryState();

  const retailerParties = db.retailers.map((r) => {
    const overdueDays = computeOverdueDays(r.oldest_unpaid_date, r.current_balance_inr);
    const isOverdue = r.current_balance_inr > 0 && overdueDays > r.credit_cycle_days;
    return {
      party_id: r.buyer_id,
      name: r.name,
      role: "retailer" as const,
      relation: "receivable_to_take" as const,
      pending_balance_inr: r.current_balance_inr,
      credit_limit_inr: r.credit_limit_inr,
      credit_cycle_days: r.credit_cycle_days,
      overdue_days: overdueDays,
      is_overdue: isOverdue,
      oldest_unpaid_date: r.oldest_unpaid_date,
    };
  });

  const supplierParties = db.suppliers.map((s) => ({
    party_id: s.supplier_id,
    name: s.name,
    role: "supplier" as const,
    relation: "payable_to_give" as const,
    pending_balance_inr: s.pending_payable_inr,
    items_supplied: s.items_supplied,
    phone: s.phone,
  }));

  const pool =
    role === "retailer"
      ? retailerParties
      : role === "supplier"
      ? supplierParties
      : [...retailerParties, ...supplierParties];

  const query = partyName?.trim() ?? "";
  const matchedParties = query ? findAllByName(pool, query) : pool;

  const matchedNames = new Set(matchedParties.map((p) => normalizeText(p.name)));
  const recentKhata = [...db.khata_entries]
    .filter((k) => k.status === "committed")
    .filter((k) => !query || matchedNames.has(normalizeText(k.party_name)))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);

  return {
    matched: matchedParties.length > 0,
    query: query || null,
    role: role ?? "all",
    count: matchedParties.length,
    parties: matchedParties,
    recent_khata_entries: recentKhata,
    ...(matchedParties.length === 0
      ? { available_parties: pool.map((p) => `${p.name} (${p.role})`) }
      : {}),
    state: db,
  };
}

export async function getPendingPaymentsSummary() {
  const db = await getBakeryState();

  const retailers = db.retailers.map((r) => {
    const overdueDays = computeOverdueDays(r.oldest_unpaid_date, r.current_balance_inr);
    return {
      buyer_id: r.buyer_id,
      name: r.name,
      current_balance_inr: r.current_balance_inr,
      credit_limit_inr: r.credit_limit_inr,
      credit_cycle_days: r.credit_cycle_days,
      overdue_days: overdueDays,
      is_overdue: r.current_balance_inr > 0 && overdueDays > r.credit_cycle_days,
    };
  });

  const suppliers = db.suppliers.map((s) => ({
    supplier_id: s.supplier_id,
    name: s.name,
    pending_payable_inr: s.pending_payable_inr,
    items_supplied: s.items_supplied,
  }));

  const unpaidUtilityBills = db.utility_bills.filter((b) => b.status === "due");

  const totalReceivablesInr = retailers.reduce(
    (sum, r) => sum + r.current_balance_inr,
    0
  );
  const totalPayablesInr = suppliers.reduce(
    (sum, s) => sum + s.pending_payable_inr,
    0
  );
  const totalUnpaidBillsInr = unpaidUtilityBills.reduce(
    (sum, b) => sum + b.amount_inr,
    0
  );

  return {
    total_receivables_inr: totalReceivablesInr,
    overdue_retailers: retailers.filter((r) => r.is_overdue),
    retailers,
    total_payables_inr: totalPayablesInr,
    suppliers,
    unpaid_utility_bills: unpaidUtilityBills,
    total_unpaid_bills_inr: totalUnpaidBillsInr,
    net_receivable_minus_payable_inr: totalReceivablesInr - totalPayablesInr,
    state: db,
  };
}

export function computeOverdueDays(oldestUnpaidDate: string, currentBalanceInr: number): number {
  if (currentBalanceInr <= 0 || !oldestUnpaidDate) return 0;
  const diffMs = Date.now() - new Date(oldestUnpaidDate).getTime();
  return Math.max(0, Math.floor(diffMs / 86400000));
}

export interface CheckStockAndCreditResult {
  status: "OK" | "BLOCKED";
  reason?: string;
  buyer_name: string;
  item_name: string;
  qty: number;
  unit?: BakedProductUnit;
  unit_price_inr?: number;
  amount_inr: number;
  current_balance_inr?: number;
  projected_balance_inr?: number;
  credit_limit_inr?: number;
  overdue_days?: number;
  stock_available?: number;
}

export async function checkStockAndCredit(
  buyerName: string,
  itemName: string,
  qty: number
): Promise<CheckStockAndCreditResult> {
  const db = await getBakeryState();
  return evaluateStockAndCredit(db, buyerName, itemName, qty);
}

function evaluateStockAndCredit(
  db: BakeryDatabase,
  buyerName: string,
  itemName: string,
  qty: number
): CheckStockAndCreditResult {
  if (!Number.isFinite(qty) || qty <= 0) {
    return {
      status: "BLOCKED",
      reason: `Quantity must be greater than zero (received ${qty}).`,
      buyer_name: buyerName,
      item_name: itemName,
      qty,
      amount_inr: 0,
    };
  }

  const buyer = findByName(db.retailers, buyerName);
  if (!buyer) {
    return {
      status: "BLOCKED",
      reason: `Retailer "${buyerName}" not found in Receivables register.`,
      buyer_name: buyerName,
      item_name: itemName,
      qty,
      amount_inr: 0,
    };
  }

  // Strictly enforce separation: B2B credit sales only check baked_products
  const item = findByName(db.baked_products, itemName);
  if (!item) {
    const rawMatch = findByName(db.raw_materials, itemName);
    return {
      status: "BLOCKED",
      reason: rawMatch
        ? `"${rawMatch.name}" is a raw material and cannot be sold on B2B credit. Only baked products can be dispatched.`
        : `Baked product "${itemName}" not found.`,
      buyer_name: buyer.name,
      item_name: itemName,
      qty,
      amount_inr: 0,
    };
  }

  const amountInr = Math.round(item.selling_price_inr * qty);
  const overdueDays = computeOverdueDays(buyer.oldest_unpaid_date, buyer.current_balance_inr);
  const projectedBalance = buyer.current_balance_inr + amountInr;
  const stock = computeBakedProductStock(item);

  if (stock.sellableQuantity < qty) {
    const expiredDetail = stock.hasExpiredStock
      ? `Blocked: ${item.name} has ${stock.sellableQuantity} sellable units (${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot sell expired stock.`
      : `Insufficient stock for ${item.name}: requested ${qty} ${item.unit}, only ${stock.sellableQuantity} sellable units available.`;
    return {
      status: "BLOCKED",
      reason: expiredDetail,
      buyer_name: buyer.name,
      item_name: item.name,
      qty,
      unit: item.unit,
      unit_price_inr: item.selling_price_inr,
      amount_inr: amountInr,
      current_balance_inr: buyer.current_balance_inr,
      projected_balance_inr: projectedBalance,
      credit_limit_inr: buyer.credit_limit_inr,
      overdue_days: overdueDays,
      stock_available: stock.sellableQuantity,
    };
  }

  if (buyer.current_balance_inr > 0 && overdueDays > buyer.credit_cycle_days) {
    return {
      status: "BLOCKED",
      reason: `Overdue alert: ${buyer.name} has ₹${buyer.current_balance_inr.toLocaleString("en-IN")} unpaid for ${overdueDays} days (exceeds ${buyer.credit_cycle_days}-day credit cycle).`,
      buyer_name: buyer.name,
      item_name: item.name,
      qty,
      unit: item.unit,
      unit_price_inr: item.selling_price_inr,
      amount_inr: amountInr,
      current_balance_inr: buyer.current_balance_inr,
      projected_balance_inr: projectedBalance,
      credit_limit_inr: buyer.credit_limit_inr,
      overdue_days: overdueDays,
      stock_available: stock.sellableQuantity,
    };
  }

  if (projectedBalance > buyer.credit_limit_inr) {
    return {
      status: "BLOCKED",
      reason: `Credit limit exceeded for ${buyer.name}: ₹${buyer.current_balance_inr.toLocaleString("en-IN")} + ₹${amountInr.toLocaleString("en-IN")} = ₹${projectedBalance.toLocaleString("en-IN")} (limit ₹${buyer.credit_limit_inr.toLocaleString("en-IN")}).`,
      buyer_name: buyer.name,
      item_name: item.name,
      qty,
      unit: item.unit,
      unit_price_inr: item.selling_price_inr,
      amount_inr: amountInr,
      current_balance_inr: buyer.current_balance_inr,
      projected_balance_inr: projectedBalance,
      credit_limit_inr: buyer.credit_limit_inr,
      overdue_days: overdueDays,
      stock_available: stock.sellableQuantity,
    };
  }

  return {
    status: "OK",
    buyer_name: buyer.name,
    item_name: item.name,
    qty,
    unit: item.unit,
    unit_price_inr: item.selling_price_inr,
    amount_inr: amountInr,
    current_balance_inr: buyer.current_balance_inr,
    projected_balance_inr: projectedBalance,
    credit_limit_inr: buyer.credit_limit_inr,
    overdue_days: overdueDays,
    stock_available: stock.sellableQuantity,
  };
}

function applyCreditSaleMutation(
  db: BakeryDatabase,
  buyerName: string,
  itemName: string,
  qty: number,
  allowCreditOverride: boolean
): {
  entry: KhataEntry;
  item: BakedProductItem;
  buyer: Retailer;
  undoRecord: UndoRecord;
  movement: StockMovement;
} {
  const buyer = findByName(db.retailers, buyerName);
  if (!buyer) {
    throw new Error(`Retailer "${buyerName}" not found.`);
  }
  const item = findByName(db.baked_products, itemName);
  if (!item) {
    throw new Error(`Baked product "${itemName}" not found.`);
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error(`Quantity must be greater than zero.`);
  }
  const nowMs = Date.now();
  const stock = computeBakedProductStock(item, nowMs);
  if (stock.sellableQuantity < qty) {
    throw new Error(
      stock.hasExpiredStock
        ? `Blocked: ${item.name} has ${stock.sellableQuantity} sellable units (${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot create sales from expired stock.`
        : `Insufficient stock for ${item.name}: requested ${qty} ${item.unit}, available ${stock.sellableQuantity} sellable units.`
    );
  }

  if (!allowCreditOverride) {
    const check = evaluateStockAndCredit(db, buyer.name, item.name, qty);
    if (check.status === "BLOCKED") {
      throw new Error(check.reason || "Credit check blocked.");
    }
  }

  const amountInr = Math.round(item.selling_price_inr * qty);
  const nowIso = new Date(nowMs).toISOString();
  const prevOldestDate = buyer.oldest_unpaid_date;
  const prevCreditStartDate = buyer.creditStartDate;
  const prevBatches = cloneBatches(item.batches) ?? [];

  if (buyer.current_balance_inr <= 0 || !buyer.creditStartDate) {
    buyer.oldest_unpaid_date = nowIso;
    buyer.creditStartDate = nowIso;
  }
  buyer.creditPeriodDays =
    buyer.creditPeriodDays ?? buyer.credit_cycle_days ?? DEFAULT_CREDIT_PERIOD_DAYS;
  buyer.current_balance_inr += amountInr;
  const updatedItem = deductSellableStockFromItem(item, qty, nowMs);
  Object.assign(item, updatedItem);

  const entry: KhataEntry = {
    txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    direction: "out",
    category: "retailer_credit_sale",
    party_name: buyer.name,
    description: `${qty} ${item.unit} ${item.name} on ${buyer.credit_cycle_days}-day credit`,
    amount_inr: amountInr,
    payment_mode: "Credit",
    status: "committed",
    created_at: nowIso,
  };
  db.khata_entries.push(entry);

  const movement = createStockMovementRecord({
    timestamp: nowIso,
    category: "baked_product",
    direction: "OUT",
    channel: "Retailer Credit Dispatch",
    partyName: buyer.name,
    itemName: item.name,
    quantity: qty,
    unit: item.unit,
    amountInr,
  });
  db.stock_movements = db.stock_movements ?? [];
  db.stock_movements.unshift(movement);

  const undoRecord: UndoRecord = {
    undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "retailer_credit_sale",
    summary: `Reversed ${qty} ${item.unit} ${item.name} credit sale to ${buyer.name}`,
    txn_id: entry.txn_id,
    item_id: item.item_id,
    qty,
    buyer_id: buyer.buyer_id,
    amount_inr: amountInr,
    prev_oldest_unpaid_date: prevOldestDate,
    prev_credit_start_date: prevCreditStartDate,
    ...(prevBatches.length > 0 ? { prev_batches: prevBatches } : {}),
    movement_ids: [movement.id],
  };

  db.undo_stack = db.undo_stack ?? [];
  db.undo_stack.push(undoRecord);

  return { entry, item, buyer, undoRecord, movement };
}

export async function commitCreditSale(
  buyerName: string,
  itemName: string,
  qty: number,
  options?: { allowCreditOverride?: boolean }
) {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    const allowOverride = Boolean(options?.allowCreditOverride);

    if (fsDb) {
      const current = await readFirestoreDatabase(fsDb, true);
      const { entry, item, buyer, undoRecord, movement } = applyCreditSaleMutation(
        current,
        buyerName,
        itemName,
        qty,
        allowOverride
      );

      await fsDb.runTransaction(async (tx) => {
        const buyerRef = fsDb.collection(COLLECTIONS.retailers).doc(buyer.buyer_id);
        const itemRef = fsDb.collection(COLLECTIONS.baked_products).doc(item.item_id);
        const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
        const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(entry.txn_id);

        const [buyerSnap, itemSnap, undoSnap] = await Promise.all([
          tx.get(buyerRef),
          tx.get(itemRef),
          tx.get(undoRef),
        ]);

        const freshBuyer = buyerSnap.data() as Retailer | undefined;
        const freshItem = itemSnap.data() as BakedProductItem | undefined;
        if (!freshBuyer || !freshItem) {
          throw new Error("Target retailer or baked product not found in Firestore.");
        }
        const txNowMs = Date.now();
        const freshStock = computeBakedProductStock(freshItem, txNowMs);
        if (freshStock.sellableQuantity < qty) {
          throw new Error(
            freshStock.hasExpiredStock
              ? `Blocked: ${freshItem.name} has ${freshStock.sellableQuantity} sellable units (${freshStock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot sell expired stock.`
              : `Insufficient stock for ${freshItem.name}: requested ${qty} ${freshItem.unit}, available ${freshStock.sellableQuantity} sellable units.`
          );
        }

        const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
        const updatedItem = deductSellableStockFromItem(freshItem, qty, txNowMs);
        const updatedUndo: UndoRecord = {
          ...undoRecord,
          prev_oldest_unpaid_date: freshBuyer.oldest_unpaid_date,
          prev_credit_start_date: freshBuyer.creditStartDate ?? "",
          ...(freshItem.batches ? { prev_batches: cloneBatches(freshItem.batches) } : {}),
        };
        const shouldResetStart =
          freshBuyer.current_balance_inr <= 0 || !freshBuyer.creditStartDate;

        tx.update(buyerRef, {
          current_balance_inr: freshBuyer.current_balance_inr + entry.amount_inr,
          creditPeriodDays:
            freshBuyer.creditPeriodDays ??
            freshBuyer.credit_cycle_days ??
            DEFAULT_CREDIT_PERIOD_DAYS,
          creditStartDate: shouldResetStart
            ? entry.created_at
            : freshBuyer.creditStartDate,
          oldest_unpaid_date:
            freshBuyer.current_balance_inr <= 0
              ? entry.created_at
              : freshBuyer.oldest_unpaid_date,
        });
        tx.update(itemRef, buildBakedStockUpdatePayload(updatedItem));
        tx.set(khataRef, { ...entry });
        tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
          ...movement,
        });
        tx.set(undoRef, { records: [...existingUndo, updatedUndo] });
      });

      const state = await readFirestoreDatabase(fsDb, false);
      return {
        entry,
        item: state.baked_products.find((i) => i.item_id === item.item_id) ?? item,
        buyer: state.retailers.find((b) => b.buyer_id === buyer.buyer_id) ?? buyer,
        state,
      };
    }

    const db = await ensureLocalDatabaseFile();
    const { entry, item, buyer } = applyCreditSaleMutation(
      db,
      buyerName,
      itemName,
      qty,
      allowOverride
    );
    await writeLocalDatabase(db);
    return { entry, item, buyer, state: db };
  });
}

export async function requestOwnerApproval(
  buyerName: string,
  itemName: string,
  qty: number,
  reason: string
) {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    const db = fsDb
      ? await readFirestoreDatabase(fsDb, true)
      : await ensureLocalDatabaseFile();

    const buyer = findByName(db.retailers, buyerName);
    const item = findByName(db.baked_products, itemName);

    const resolvedBuyerName = buyer?.name ?? buyerName;
    const resolvedItemName = item?.name ?? itemName;
    const amountInr = item ? Math.round(item.selling_price_inr * qty) : 0;

    const request: ApprovalRequest = {
      request_id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      buyer_name: resolvedBuyerName,
      item_name: resolvedItemName,
      qty,
      amount_inr: amountInr,
      reason,
      status: "pending",
      created_at: new Date().toISOString(),
    };

    if (fsDb) {
      await fsDb
        .collection(COLLECTIONS.approval_queue)
        .doc(request.request_id)
        .set({ ...request });
      const state = await readFirestoreDatabase(fsDb, false);
      return { request, state };
    }

    db.approval_queue.unshift(request);
    await writeLocalDatabase(db);
    return { request, state: db };
  });
}

export async function resolveApprovalRequest(
  requestId: string,
  decision: "approved" | "rejected"
) {
  return withLock(async () => {
    const fsDb = getFirestoreClient();

    if (fsDb) {
      const current = await readFirestoreDatabase(fsDb, true);
      const req = current.approval_queue.find((r) => r.request_id === requestId);
      if (!req) {
        throw new Error(`Approval request "${requestId}" not found.`);
      }
      if (req.status !== "pending") {
        throw new Error(`Approval request "${requestId}" is already ${req.status}.`);
      }

      if (decision === "rejected") {
        await fsDb
          .collection(COLLECTIONS.approval_queue)
          .doc(requestId)
          .update({ status: "rejected" });
        const state = await readFirestoreDatabase(fsDb, false);
        const updatedReq = state.approval_queue.find((r) => r.request_id === requestId) ?? {
          ...req,
          status: "rejected" as const,
        };
        return { request: updatedReq, entry: null, state };
      }

      const { entry, item, buyer, undoRecord, movement } = applyCreditSaleMutation(
        current,
        req.buyer_name,
        req.item_name,
        req.qty,
        true
      );

      await fsDb.runTransaction(async (tx) => {
        const reqRef = fsDb.collection(COLLECTIONS.approval_queue).doc(requestId);
        const buyerRef = fsDb.collection(COLLECTIONS.retailers).doc(buyer.buyer_id);
        const itemRef = fsDb.collection(COLLECTIONS.baked_products).doc(item.item_id);
        const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
        const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(entry.txn_id);

        const [reqSnap, buyerSnap, itemSnap, undoSnap] = await Promise.all([
          tx.get(reqRef),
          tx.get(buyerRef),
          tx.get(itemRef),
          tx.get(undoRef),
        ]);

        const freshReq = reqSnap.data() as ApprovalRequest | undefined;
        const freshBuyer = buyerSnap.data() as Retailer | undefined;
        const freshItem = itemSnap.data() as BakedProductItem | undefined;
        if (!freshReq || freshReq.status !== "pending") {
          throw new Error(`Approval request "${requestId}" is no longer pending.`);
        }
        if (!freshBuyer || !freshItem) {
          throw new Error("Target retailer or baked product not found in Firestore.");
        }
        const txNowMs = Date.now();
        const freshStock = computeBakedProductStock(freshItem, txNowMs);
        if (freshStock.sellableQuantity < req.qty) {
          throw new Error(
            freshStock.hasExpiredStock
              ? `Blocked: ${freshItem.name} has ${freshStock.sellableQuantity} sellable units (${freshStock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot approve sale from expired stock.`
              : `Insufficient stock for ${freshItem.name}: requested ${req.qty} ${freshItem.unit}, available ${freshStock.sellableQuantity} sellable units.`
          );
        }

        const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
        const updatedItem = deductSellableStockFromItem(freshItem, req.qty, txNowMs);
        const shouldResetStart =
          freshBuyer.current_balance_inr <= 0 || !freshBuyer.creditStartDate;
        tx.update(reqRef, { status: "approved" });
        tx.update(buyerRef, {
          current_balance_inr: freshBuyer.current_balance_inr + entry.amount_inr,
          creditPeriodDays:
            freshBuyer.creditPeriodDays ??
            freshBuyer.credit_cycle_days ??
            DEFAULT_CREDIT_PERIOD_DAYS,
          creditStartDate: shouldResetStart
            ? entry.created_at
            : freshBuyer.creditStartDate,
          oldest_unpaid_date:
            freshBuyer.current_balance_inr <= 0
              ? entry.created_at
              : freshBuyer.oldest_unpaid_date,
        });
        tx.update(itemRef, buildBakedStockUpdatePayload(updatedItem));
        tx.set(khataRef, { ...entry });
        tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
          ...movement,
        });
        tx.set(undoRef, {
          records: [
            ...existingUndo,
            {
              ...undoRecord,
              prev_oldest_unpaid_date: freshBuyer.oldest_unpaid_date,
              prev_credit_start_date: freshBuyer.creditStartDate ?? "",
              ...(freshItem.batches ? { prev_batches: cloneBatches(freshItem.batches) } : {}),
            },
          ],
        });
      });

      const state = await readFirestoreDatabase(fsDb, false);
      const updatedReq = state.approval_queue.find((r) => r.request_id === requestId) ?? {
        ...req,
        status: "approved" as const,
      };
      return { request: updatedReq, entry, state };
    }

    const db = await ensureLocalDatabaseFile();
    const request = db.approval_queue.find((r) => r.request_id === requestId);
    if (!request) {
      throw new Error(`Approval request "${requestId}" not found.`);
    }
    if (request.status !== "pending") {
      throw new Error(`Approval request "${requestId}" is already ${request.status}.`);
    }

    if (decision === "rejected") {
      request.status = "rejected";
      await writeLocalDatabase(db);
      return { request, entry: null, state: db };
    }

    const { entry } = applyCreditSaleMutation(
      db,
      request.buyer_name,
      request.item_name,
      request.qty,
      true
    );
    request.status = "approved";
    await writeLocalDatabase(db);
    return { request, entry, state: db };
  });
}

export type StockOrPaymentActionType =
  | "supplier_stock_in"
  | "baked_batch_in"
  | "counter_sale"
  | "supplier_payment"
  | "b2b_payment"
  | "counter_collection";

function parsePaymentMode(modeInput: string, fallback: KhataPaymentMode = "UPI"): KhataPaymentMode {
  const norm = normalizeText(modeInput);
  if (norm.includes("cash")) return "Cash";
  if (norm.includes("upi")) return "UPI";
  return fallback;
}

export async function logStockOrPayment(
  actionType: StockOrPaymentActionType,
  partyName: string,
  itemOrMode: string,
  qtyOrAmount: number
) {
  return withLock(async () => {
    if (!Number.isFinite(qtyOrAmount) || qtyOrAmount <= 0) {
      throw new Error("Quantity or amount must be greater than zero.");
    }

    const fsDb = getFirestoreClient();
    const db = fsDb
      ? await readFirestoreDatabase(fsDb, true)
      : await ensureLocalDatabaseFile();

    db.undo_stack = db.undo_stack ?? [];

    if (actionType === "supplier_stock_in") {
      const rawItem = findByName(db.raw_materials, itemOrMode);
      if (!rawItem) {
        throw new Error(
          `Raw material "${itemOrMode}" not found. Supplier deliveries only update Raw Materials.`
        );
      }
      const supplier = findByName(db.suppliers, partyName || rawItem.preferred_supplier);
      const addedValueInr = Math.round(rawItem.purchase_cost_inr * qtyOrAmount);
      const nowIso = new Date().toISOString();
      const movement = createStockMovementRecord({
        timestamp: nowIso,
        category: "raw_material",
        direction: "IN",
        channel: "Supplier Restock",
        partyName: supplier?.name ?? (partyName || rawItem.preferred_supplier),
        itemName: rawItem.name,
        quantity: qtyOrAmount,
        unit: rawItem.unit,
        amountInr: addedValueInr,
      });
      const undoRecord: UndoRecord = {
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "supplier_stock_in",
        summary: `Reversed +${qtyOrAmount} ${rawItem.unit} ${rawItem.name} delivery from ${supplier?.name ?? partyName}`,
        item_id: rawItem.item_id,
        qty: qtyOrAmount,
        supplier_id: supplier?.supplier_id,
        amount_inr: addedValueInr,
        prev_credit_start_date: supplier?.creditStartDate ?? "",
        movement_ids: [movement.id],
      };

      if (fsDb) {
        let newQty = rawItem.qty_in_stock + qtyOrAmount;
        let newPayable = supplier ? supplier.pending_payable_inr + addedValueInr : null;

        await fsDb.runTransaction(async (tx) => {
          const itemRef = fsDb.collection(COLLECTIONS.raw_materials).doc(rawItem.item_id);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
          const supRef = supplier
            ? fsDb.collection(COLLECTIONS.suppliers).doc(supplier.supplier_id)
            : null;

          const [itemSnap, undoSnap, supSnap] = await Promise.all([
            tx.get(itemRef),
            tx.get(undoRef),
            supRef ? tx.get(supRef) : Promise.resolve(null),
          ]);

          const freshItem = itemSnap.data() as RawMaterialItem | undefined;
          if (!freshItem) {
            throw new Error(`Raw material "${rawItem.name}" missing in Firestore.`);
          }
          newQty = freshItem.qty_in_stock + qtyOrAmount;
          tx.update(itemRef, { qty_in_stock: newQty });

          let finalUndoRecord = undoRecord;
          if (supRef && supSnap?.exists) {
            const freshSup = supSnap.data() as Supplier;
            newPayable = freshSup.pending_payable_inr + addedValueInr;
            const shouldResetSupStart =
              freshSup.pending_payable_inr <= 0 || !freshSup.creditStartDate;
            finalUndoRecord = {
              ...undoRecord,
              prev_credit_start_date: freshSup.creditStartDate ?? "",
            };
            tx.update(supRef, {
              pending_payable_inr: newPayable,
              creditPeriodDays: freshSup.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS,
              creditStartDate: shouldResetSupStart
                ? nowIso
                : freshSup.creditStartDate,
            });
          }

          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
            ...movement,
          });
          tx.set(undoRef, { records: [...existingUndo, finalUndoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action_type: actionType,
          party_name: supplier?.name ?? partyName,
          item_name: rawItem.name,
          qty: qtyOrAmount,
          unit: rawItem.unit,
          new_qty_in_stock: newQty,
          added_value_inr: addedValueInr,
          new_payable_inr: newPayable,
          state,
        };
      }

      rawItem.qty_in_stock += qtyOrAmount;
      if (supplier) {
        if (supplier.pending_payable_inr <= 0 || !supplier.creditStartDate) {
          supplier.creditStartDate = nowIso;
        }
        supplier.creditPeriodDays =
          supplier.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS;
        supplier.pending_payable_inr += addedValueInr;
      }
      db.stock_movements = db.stock_movements ?? [];
      db.stock_movements.unshift(movement);
      db.undo_stack.push(undoRecord);
      await writeLocalDatabase(db);
      return {
        action_type: actionType,
        party_name: supplier?.name ?? partyName,
        item_name: rawItem.name,
        qty: qtyOrAmount,
        unit: rawItem.unit,
        new_qty_in_stock: rawItem.qty_in_stock,
        added_value_inr: addedValueInr,
        new_payable_inr: supplier?.pending_payable_inr ?? null,
        state: db,
      };
    }

    if (actionType === "baked_batch_in") {
      const bakedItem = findByName(db.baked_products, itemOrMode);
      if (!bakedItem) {
        throw new Error(`Baked product "${itemOrMode}" not found.`);
      }
      const nowIso = new Date().toISOString();
      const batchValueInr = Math.round(bakedItem.selling_price_inr * qtyOrAmount);
      const movement = createStockMovementRecord({
        timestamp: nowIso,
        category: "baked_product",
        direction: "IN",
        channel: "Manual Adjustment",
        partyName: partyName || "Bakery Kitchen",
        itemName: bakedItem.name,
        quantity: qtyOrAmount,
        unit: bakedItem.unit,
        amountInr: batchValueInr,
      });

      if (fsDb) {
        let newQty = bakedItem.qty_in_stock + qtyOrAmount;
        await fsDb.runTransaction(async (tx) => {
          const itemRef = fsDb.collection(COLLECTIONS.baked_products).doc(bakedItem.item_id);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
          const [itemSnap, undoSnap] = await Promise.all([tx.get(itemRef), tx.get(undoRef)]);
          const freshItem = itemSnap.data() as BakedProductItem | undefined;
          if (!freshItem) {
            throw new Error(`Baked product "${bakedItem.name}" missing in Firestore.`);
          }
          const updatedItem = appendFreshBatchToItem(freshItem, qtyOrAmount, nowIso);
          newQty = updatedItem.qty_in_stock;
          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "baked_batch_in",
            summary: `Reversed fresh batch +${qtyOrAmount} ${freshItem.unit} ${freshItem.name}`,
            item_id: freshItem.item_id,
            qty: qtyOrAmount,
            prev_batches: cloneBatches(freshItem.batches) ?? [],
            prev_last_baked_at: freshItem.lastBakedAt ?? "",
            ...(freshItem.expired !== undefined ? { prev_expired: freshItem.expired } : {}),
            ...(freshItem.status !== undefined ? { prev_status: freshItem.status } : {}),
            ...(freshItem.expiryDate !== undefined ? { prev_expiry_date: freshItem.expiryDate } : {}),
            movement_ids: [movement.id],
          };
          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.update(itemRef, buildBakedStockUpdatePayload(updatedItem));
          tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
            ...movement,
          });
          tx.set(undoRef, { records: [...existingUndo, undoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action_type: actionType,
          party_name: partyName || "Bakery Kitchen",
          item_name: bakedItem.name,
          qty: qtyOrAmount,
          unit: bakedItem.unit,
          new_qty_in_stock: newQty,
          state,
        };
      }

      const undoRecord: UndoRecord = {
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "baked_batch_in",
        summary: `Reversed fresh batch +${qtyOrAmount} ${bakedItem.unit} ${bakedItem.name}`,
        item_id: bakedItem.item_id,
        qty: qtyOrAmount,
        prev_batches: cloneBatches(bakedItem.batches) ?? [],
        prev_last_baked_at: bakedItem.lastBakedAt ?? "",
        ...(bakedItem.expired !== undefined ? { prev_expired: bakedItem.expired } : {}),
        ...(bakedItem.status !== undefined ? { prev_status: bakedItem.status } : {}),
        ...(bakedItem.expiryDate !== undefined ? { prev_expiry_date: bakedItem.expiryDate } : {}),
        movement_ids: [movement.id],
      };
      const updatedItem = appendFreshBatchToItem(bakedItem, qtyOrAmount, nowIso);
      Object.assign(bakedItem, updatedItem);
      db.stock_movements = db.stock_movements ?? [];
      db.stock_movements.unshift(movement);
      db.undo_stack.push(undoRecord);
      await writeLocalDatabase(db);
      return {
        action_type: actionType,
        party_name: partyName || "Bakery Kitchen",
        item_name: bakedItem.name,
        qty: qtyOrAmount,
        unit: bakedItem.unit,
        new_qty_in_stock: bakedItem.qty_in_stock,
        state: db,
      };
    }

    if (actionType === "counter_sale") {
      const bakedItem = findByName(db.baked_products, itemOrMode);
      if (!bakedItem) {
        throw new Error(`Baked product "${itemOrMode}" not found.`);
      }
      const nowMs = Date.now();
      const stock = computeBakedProductStock(bakedItem, nowMs);
      if (stock.sellableQuantity < qtyOrAmount) {
        throw new Error(
          stock.hasExpiredStock
            ? `Blocked: ${bakedItem.name} has ${stock.sellableQuantity} sellable units (${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot sell expired stock.`
            : `Insufficient stock for ${bakedItem.name}: requested ${qtyOrAmount} ${bakedItem.unit}, available ${stock.sellableQuantity} sellable units.`
        );
      }

      const resolvedParty = partyName?.trim() || "Walk-in Counter";
      const amountInr = Math.round(bakedItem.selling_price_inr * qtyOrAmount);
      const nowIso = new Date(nowMs).toISOString();
      const entry: KhataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "in",
        category: "counter_collection",
        party_name: resolvedParty,
        description: `${qtyOrAmount} ${bakedItem.unit} ${bakedItem.name} counter sale`,
        amount_inr: amountInr,
        payment_mode: "Cash",
        status: "committed",
        created_at: nowIso,
      };
      const movement = createStockMovementRecord({
        timestamp: nowIso,
        category: "baked_product",
        direction: "OUT",
        channel: "Counter Sale",
        partyName: resolvedParty,
        itemName: bakedItem.name,
        quantity: qtyOrAmount,
        unit: bakedItem.unit,
        amountInr,
      });

      if (fsDb) {
        let newQty = Math.max(0, roundQty3(bakedItem.qty_in_stock - qtyOrAmount));
        await fsDb.runTransaction(async (tx) => {
          const itemRef = fsDb.collection(COLLECTIONS.baked_products).doc(bakedItem.item_id);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
          const [itemSnap, undoSnap] = await Promise.all([tx.get(itemRef), tx.get(undoRef)]);
          const freshItem = itemSnap.data() as BakedProductItem | undefined;
          if (!freshItem) {
            throw new Error(`Baked product "${bakedItem.name}" missing in Firestore.`);
          }
          const txNowMs = Date.now();
          const freshStock = computeBakedProductStock(freshItem, txNowMs);
          if (freshStock.sellableQuantity < qtyOrAmount) {
            throw new Error(
              freshStock.hasExpiredStock
                ? `Blocked: ${freshItem.name} has ${freshStock.sellableQuantity} sellable units (${freshStock.expiredQuantity} expired units awaiting Day-End Wastage Closeout). Cannot sell expired stock.`
                : `Insufficient stock for ${freshItem.name}: requested ${qtyOrAmount} ${freshItem.unit}, available ${freshStock.sellableQuantity} sellable units.`
            );
          }
          const updatedItem = deductSellableStockFromItem(freshItem, qtyOrAmount, txNowMs);
          newQty = updatedItem.qty_in_stock;
          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "counter_sale",
            summary: `Reversed counter sale ${qtyOrAmount} ${freshItem.unit} ${freshItem.name}`,
            txn_id: entry.txn_id,
            item_id: freshItem.item_id,
            qty: qtyOrAmount,
            amount_inr: amountInr,
            ...(freshItem.batches ? { prev_batches: cloneBatches(freshItem.batches) } : {}),
            movement_ids: [movement.id],
          };
          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.update(itemRef, buildBakedStockUpdatePayload(updatedItem));
          tx.set(fsDb.collection(COLLECTIONS.khata_entries).doc(entry.txn_id), { ...entry });
          tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
            ...movement,
          });
          tx.set(undoRef, { records: [...existingUndo, undoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action_type: actionType,
          party_name: resolvedParty,
          item_name: bakedItem.name,
          qty: qtyOrAmount,
          unit: bakedItem.unit,
          new_qty_in_stock: newQty,
          amount_inr: amountInr,
          entry,
          state,
        };
      }

      const undoRecord: UndoRecord = {
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "counter_sale",
        summary: `Reversed counter sale ${qtyOrAmount} ${bakedItem.unit} ${bakedItem.name}`,
        txn_id: entry.txn_id,
        item_id: bakedItem.item_id,
        qty: qtyOrAmount,
        amount_inr: amountInr,
        ...(bakedItem.batches ? { prev_batches: cloneBatches(bakedItem.batches) } : {}),
        movement_ids: [movement.id],
      };
      const updatedItem = deductSellableStockFromItem(bakedItem, qtyOrAmount, nowMs);
      Object.assign(bakedItem, updatedItem);
      db.khata_entries.push(entry);
      db.stock_movements = db.stock_movements ?? [];
      db.stock_movements.unshift(movement);
      db.undo_stack.push(undoRecord);
      await writeLocalDatabase(db);
      return {
        action_type: actionType,
        party_name: resolvedParty,
        item_name: bakedItem.name,
        qty: qtyOrAmount,
        unit: bakedItem.unit,
        new_qty_in_stock: bakedItem.qty_in_stock,
        amount_inr: amountInr,
        entry,
        state: db,
      };
    }

    if (actionType === "supplier_payment") {
      const supplier = findByName(db.suppliers, partyName);
      if (!supplier) {
        throw new Error(`Supplier "${partyName}" not found.`);
      }
      const requestedPay = Math.round(qtyOrAmount);
      const mode = parsePaymentMode(itemOrMode, "UPI");
      const txnId = `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      if (fsDb) {
        let actualPaid = requestedPay;
        let remainingPayable = supplier.pending_payable_inr;
        let entry!: KhataEntry;

        await fsDb.runTransaction(async (tx) => {
          const supRef = fsDb.collection(COLLECTIONS.suppliers).doc(supplier.supplier_id);
          const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(txnId);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);

          const [supSnap, undoSnap] = await Promise.all([tx.get(supRef), tx.get(undoRef)]);
          const freshSup = supSnap.data() as Supplier | undefined;
          if (!freshSup) {
            throw new Error(`Supplier "${supplier.name}" missing in Firestore.`);
          }

          actualPaid = Math.min(requestedPay, freshSup.pending_payable_inr || requestedPay);
          remainingPayable = Math.max(0, freshSup.pending_payable_inr - actualPaid);
          entry = {
            txn_id: txnId,
            direction: "out",
            category: "supplier_payment",
            party_name: freshSup.name,
            description: `Supplier payment to ${freshSup.name} via ${mode}`,
            amount_inr: actualPaid,
            payment_mode: mode,
            status: "committed",
            created_at: nowIso,
          };
          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "supplier_payment",
            summary: `Reversed ₹${actualPaid.toLocaleString("en-IN")} payment to ${freshSup.name}`,
            txn_id: txnId,
            supplier_id: freshSup.supplier_id,
            amount_inr: actualPaid,
            prev_credit_start_date: freshSup.creditStartDate ?? "",
          };
          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.update(supRef, {
            pending_payable_inr: remainingPayable,
            ...(remainingPayable === 0 ? { creditStartDate: "" } : {}),
          });
          tx.set(khataRef, { ...entry });
          tx.set(undoRef, { records: [...existingUndo, undoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action_type: actionType,
          party_name: supplier.name,
          mode,
          amount_inr: actualPaid,
          remaining_payable_inr: remainingPayable,
          entry,
          state,
        };
      }

      const prevSupStartDate = supplier.creditStartDate ?? "";
      const actualPaid = Math.min(requestedPay, supplier.pending_payable_inr || requestedPay);
      supplier.pending_payable_inr = Math.max(0, supplier.pending_payable_inr - actualPaid);
      if (supplier.pending_payable_inr === 0) {
        supplier.creditStartDate = "";
      }
      const entry: KhataEntry = {
        txn_id: txnId,
        direction: "out",
        category: "supplier_payment",
        party_name: supplier.name,
        description: `Supplier payment to ${supplier.name} via ${mode}`,
        amount_inr: actualPaid,
        payment_mode: mode,
        status: "committed",
        created_at: nowIso,
      };
      db.khata_entries.push(entry);
      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "supplier_payment",
        summary: `Reversed ₹${actualPaid.toLocaleString("en-IN")} payment to ${supplier.name}`,
        txn_id: entry.txn_id,
        supplier_id: supplier.supplier_id,
        amount_inr: actualPaid,
        prev_credit_start_date: prevSupStartDate,
      });
      await writeLocalDatabase(db);
      return {
        action_type: actionType,
        party_name: supplier.name,
        mode,
        amount_inr: actualPaid,
        remaining_payable_inr: supplier.pending_payable_inr,
        entry,
        state: db,
      };
    }

    if (actionType === "b2b_payment") {
      const buyer = findByName(db.retailers, partyName);
      if (!buyer) {
        throw new Error(`Retailer "${partyName}" not found.`);
      }
      const paymentInr = Math.round(qtyOrAmount);
      const mode = parsePaymentMode(itemOrMode, "UPI");
      const txnId = `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      if (fsDb) {
        let remainingBalance = buyer.current_balance_inr;
        let entry!: KhataEntry;

        await fsDb.runTransaction(async (tx) => {
          const buyerRef = fsDb.collection(COLLECTIONS.retailers).doc(buyer.buyer_id);
          const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(txnId);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);

          const [buyerSnap, undoSnap] = await Promise.all([tx.get(buyerRef), tx.get(undoRef)]);
          const freshBuyer = buyerSnap.data() as Retailer | undefined;
          if (!freshBuyer) {
            throw new Error(`Retailer "${buyer.name}" missing in Firestore.`);
          }
          const prevOldestDate = freshBuyer.oldest_unpaid_date;
          const prevCreditStartDate = freshBuyer.creditStartDate ?? "";
          remainingBalance = Math.max(0, freshBuyer.current_balance_inr - paymentInr);
          entry = {
            txn_id: txnId,
            direction: "in",
            category: "retailer_payment",
            party_name: freshBuyer.name,
            description: `Retailer credit settlement via ${mode}`,
            amount_inr: paymentInr,
            payment_mode: mode,
            status: "committed",
            created_at: nowIso,
          };
          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "b2b_payment",
            summary: `Reversed ₹${paymentInr.toLocaleString("en-IN")} collection from ${freshBuyer.name}`,
            txn_id: txnId,
            buyer_id: freshBuyer.buyer_id,
            amount_inr: paymentInr,
            prev_oldest_unpaid_date: prevOldestDate,
            prev_credit_start_date: prevCreditStartDate,
          };
          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.update(buyerRef, {
            current_balance_inr: remainingBalance,
            oldest_unpaid_date: remainingBalance === 0 ? "" : prevOldestDate,
            creditStartDate: remainingBalance === 0 ? "" : prevCreditStartDate,
          });
          tx.set(khataRef, { ...entry });
          tx.set(undoRef, { records: [...existingUndo, undoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action_type: actionType,
          party_name: buyer.name,
          mode,
          amount_inr: paymentInr,
          remaining_balance_inr: remainingBalance,
          entry,
          state,
        };
      }

      const prevOldestDate = buyer.oldest_unpaid_date;
      const prevCreditStartDate = buyer.creditStartDate ?? "";
      buyer.current_balance_inr = Math.max(0, buyer.current_balance_inr - paymentInr);
      if (buyer.current_balance_inr === 0) {
        buyer.oldest_unpaid_date = "";
        buyer.creditStartDate = "";
      }
      const entry: KhataEntry = {
        txn_id: txnId,
        direction: "in",
        category: "retailer_payment",
        party_name: buyer.name,
        description: `Retailer credit settlement via ${mode}`,
        amount_inr: paymentInr,
        payment_mode: mode,
        status: "committed",
        created_at: nowIso,
      };
      db.khata_entries.push(entry);
      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "b2b_payment",
        summary: `Reversed ₹${paymentInr.toLocaleString("en-IN")} collection from ${buyer.name}`,
        txn_id: entry.txn_id,
        buyer_id: buyer.buyer_id,
        amount_inr: paymentInr,
        prev_oldest_unpaid_date: prevOldestDate,
        prev_credit_start_date: prevCreditStartDate,
      });
      await writeLocalDatabase(db);
      return {
        action_type: actionType,
        party_name: buyer.name,
        mode,
        amount_inr: paymentInr,
        remaining_balance_inr: buyer.current_balance_inr,
        entry,
        state: db,
      };
    }

    // actionType === "counter_collection"
    const amountInr = Math.round(qtyOrAmount);
    const mode = parsePaymentMode(itemOrMode, "Cash");
    const entry: KhataEntry = {
      txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction: "in",
      category: "counter_collection",
      party_name: partyName || "Counter Collection",
      description:
        itemOrMode && !["cash", "upi"].includes(normalizeText(itemOrMode))
          ? itemOrMode
          : `End-of-day walk-in bakery counter sales — ${mode}`,
      amount_inr: amountInr,
      payment_mode: mode,
      status: "committed",
      created_at: new Date().toISOString(),
    };
    const undoRecord: UndoRecord = {
      undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "counter_collection",
      summary: `Reversed EOD counter collection ₹${amountInr.toLocaleString("en-IN")}`,
      txn_id: entry.txn_id,
      amount_inr: amountInr,
    };

    if (fsDb) {
      await fsDb.runTransaction(async (tx) => {
        const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(entry.txn_id);
        const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
        const undoSnap = await tx.get(undoRef);
        const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
        tx.set(khataRef, { ...entry });
        tx.set(undoRef, { records: [...existingUndo, undoRecord] });
      });
      const state = await readFirestoreDatabase(fsDb, false);
      return {
        action_type: actionType,
        party_name: entry.party_name,
        mode,
        amount_inr: amountInr,
        entry,
        state,
      };
    }

    db.khata_entries.push(entry);
    db.undo_stack.push(undoRecord);
    await writeLocalDatabase(db);
    return {
      action_type: actionType,
      party_name: entry.party_name,
      mode,
      amount_inr: amountInr,
      entry,
      state: db,
    };
  });
}

export async function logOrCheckUtilityBill(
  billName: string,
  action: "check" | "pay" | "log",
  amountInr?: number
) {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    const db = fsDb
      ? await readFirestoreDatabase(fsDb, true)
      : await ensureLocalDatabaseFile();
    db.undo_stack = db.undo_stack ?? [];

    if (action === "check") {
      const dueBills = db.utility_bills.filter((b) => b.status === "due");
      const totalDueInr = dueBills.reduce((sum, b) => sum + b.amount_inr, 0);
      return {
        action,
        due_bills: dueBills,
        all_bills: db.utility_bills,
        total_due_inr: totalDueInr,
        state: db,
      };
    }

    const existing = billName ? findByName(db.utility_bills, billName) : undefined;
    if (action === "pay") {
      if (!existing) {
        throw new Error(`Utility bill "${billName}" not found.`);
      }
      const txnId = `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      if (fsDb) {
        let updatedBill!: UtilityBill;
        let entry!: KhataEntry;

        await fsDb.runTransaction(async (tx) => {
          const billRef = fsDb.collection(COLLECTIONS.utility_bills).doc(existing.bill_id);
          const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(txnId);
          const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);

          const [billSnap, undoSnap] = await Promise.all([tx.get(billRef), tx.get(undoRef)]);
          const freshBill = billSnap.data() as UtilityBill | undefined;
          if (!freshBill) {
            throw new Error(`Utility bill "${existing.name}" missing in Firestore.`);
          }
          const prevStatus = freshBill.status;
          const finalAmount =
            amountInr && amountInr > 0 ? Math.round(amountInr) : freshBill.amount_inr;

          updatedBill = {
            ...freshBill,
            status: "paid",
            amount_inr: finalAmount,
          };
          entry = {
            txn_id: txnId,
            direction: "out",
            category: "utility_payment",
            party_name: freshBill.name,
            description: `Utility bill payment — ${freshBill.name}`,
            amount_inr: finalAmount,
            payment_mode: "UPI",
            status: "committed",
            created_at: nowIso,
          };
          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "utility_payment",
            summary: `Reversed utility payment for ${freshBill.name}`,
            txn_id: txnId,
            bill_id: freshBill.bill_id,
            amount_inr: finalAmount,
            prev_bill_status: prevStatus,
          };
          const existingUndo = (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? [];
          tx.update(billRef, { status: "paid", amount_inr: finalAmount });
          tx.set(khataRef, { ...entry });
          tx.set(undoRef, { records: [...existingUndo, undoRecord] });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action,
          bill: updatedBill,
          entry,
          due_bills: state.utility_bills.filter((b) => b.status === "due"),
          state,
        };
      }

      const prevStatus = existing.status;
      existing.status = "paid";
      if (amountInr && amountInr > 0) {
        existing.amount_inr = Math.round(amountInr);
      }
      const entry: KhataEntry = {
        txn_id: txnId,
        direction: "out",
        category: "utility_payment",
        party_name: existing.name,
        description: `Utility bill payment — ${existing.name}`,
        amount_inr: existing.amount_inr,
        payment_mode: "UPI",
        status: "committed",
        created_at: nowIso,
      };
      db.khata_entries.push(entry);
      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "utility_payment",
        summary: `Reversed utility payment for ${existing.name}`,
        txn_id: entry.txn_id,
        bill_id: existing.bill_id,
        amount_inr: existing.amount_inr,
        prev_bill_status: prevStatus,
      });
      await writeLocalDatabase(db);
      return {
        action,
        bill: existing,
        entry,
        due_bills: db.utility_bills.filter((b) => b.status === "due"),
        state: db,
      };
    }

    // action === "log"
    if (existing) {
      const updatedAmount =
        amountInr && amountInr > 0 ? Math.round(amountInr) : existing.amount_inr;
      if (fsDb) {
        await fsDb
          .collection(COLLECTIONS.utility_bills)
          .doc(existing.bill_id)
          .update({ amount_inr: updatedAmount, status: "due" });
        const state = await readFirestoreDatabase(fsDb, false);
        return {
          action,
          bill: { ...existing, amount_inr: updatedAmount, status: "due" as const },
          due_bills: state.utility_bills.filter((b) => b.status === "due"),
          state,
        };
      }
      existing.amount_inr = updatedAmount;
      existing.status = "due";
      await writeLocalDatabase(db);
      return {
        action,
        bill: existing,
        due_bills: db.utility_bills.filter((b) => b.status === "due"),
        state: db,
      };
    }

    const newBill: UtilityBill = {
      bill_id: `bill_${Date.now()}`,
      name: billName || "Miscellaneous Utility",
      amount_inr: Math.round(amountInr ?? 0),
      due_date: daysFromToday(7).slice(0, 10),
      status: "due",
    };

    if (fsDb) {
      await fsDb
        .collection(COLLECTIONS.utility_bills)
        .doc(newBill.bill_id)
        .set({ ...newBill });
      const state = await readFirestoreDatabase(fsDb, false);
      return {
        action,
        bill: newBill,
        due_bills: state.utility_bills.filter((b) => b.status === "due"),
        state,
      };
    }

    db.utility_bills.push(newBill);
    await writeLocalDatabase(db);
    return {
      action,
      bill: newBill,
      due_bills: db.utility_bills.filter((b) => b.status === "due"),
      state: db,
    };
  });
}

function buildUndoBakedRestoreFields(
  record: UndoRecord,
  nextQtyInStock: number
): Record<string, unknown> {
  return {
    qty_in_stock: nextQtyInStock,
    ...(record.prev_batches !== undefined ? { batches: record.prev_batches } : {}),
    ...(record.prev_last_baked_at !== undefined
      ? { lastBakedAt: record.prev_last_baked_at }
      : {}),
    ...(record.prev_expired !== undefined ? { expired: record.prev_expired } : {}),
    ...(record.prev_status !== undefined ? { status: record.prev_status } : {}),
    ...(record.prev_expiry_date !== undefined
      ? { expiryDate: record.prev_expiry_date }
      : {}),
  };
}

function applyUndoBakedRestoreLocal(
  item: BakedProductItem,
  record: UndoRecord,
  nextQtyInStock: number
) {
  item.qty_in_stock = nextQtyInStock;
  if (record.prev_batches !== undefined) {
    item.batches = record.prev_batches;
  }
  if (record.prev_last_baked_at !== undefined) {
    item.lastBakedAt = record.prev_last_baked_at || undefined;
  }
  if (record.prev_expired !== undefined) {
    item.expired = record.prev_expired;
  }
  if (record.prev_status !== undefined) {
    item.status = record.prev_status;
  }
  if (record.prev_expiry_date !== undefined) {
    item.expiryDate = record.prev_expiry_date;
  }
}

export async function undoLastAction() {
  return withLock(async () => {
    const fsDb = getFirestoreClient();

    if (fsDb) {
      let undoneRecord!: UndoRecord;
      let undoneEntry: KhataEntry | null = null;

      await fsDb.runTransaction(async (tx) => {
        const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
        const undoSnap = await tx.get(undoRef);
        const records = [
          ...((undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ?? []),
        ];

        const record = records.pop();

        if (record) {
          undoneRecord = record;
          const khataRef = record.txn_id
            ? fsDb.collection(COLLECTIONS.khata_entries).doc(record.txn_id)
            : null;
          const buyerRef = record.buyer_id
            ? fsDb.collection(COLLECTIONS.retailers).doc(record.buyer_id)
            : null;
          const bakedRef =
            (record.kind === "retailer_credit_sale" ||
              record.kind === "baked_batch_in" ||
              record.kind === "production_batch" ||
              record.kind === "day_end_closeout" ||
              record.kind === "counter_sale") &&
            record.item_id
              ? fsDb.collection(COLLECTIONS.baked_products).doc(record.item_id)
              : null;
          const rawRef =
            record.kind === "supplier_stock_in" && record.item_id
              ? fsDb.collection(COLLECTIONS.raw_materials).doc(record.item_id)
              : null;
          const supRef = record.supplier_id
            ? fsDb.collection(COLLECTIONS.suppliers).doc(record.supplier_id)
            : null;
          const billRef = record.bill_id
            ? fsDb.collection(COLLECTIONS.utility_bills).doc(record.bill_id)
            : null;
          const scannedRawDeltas = record.scanned_raw_deltas ?? [];
          const scannedRawRefs = scannedRawDeltas.map((d) =>
            fsDb.collection(COLLECTIONS.raw_materials).doc(d.item_id)
          );
          const productionRawDeltas = record.production_raw_deltas ?? [];
          const productionRawRefs = productionRawDeltas.map((d) =>
            fsDb.collection(COLLECTIONS.raw_materials).doc(d.item_id)
          );

          // All Firestore transaction reads must precede writes
          const [
            khataSnap,
            buyerSnap,
            bakedSnap,
            rawSnap,
            supSnap,
            billSnap,
            ...extraRawSnaps
          ] = await Promise.all([
            khataRef ? tx.get(khataRef) : Promise.resolve(null),
            buyerRef ? tx.get(buyerRef) : Promise.resolve(null),
            bakedRef ? tx.get(bakedRef) : Promise.resolve(null),
            rawRef ? tx.get(rawRef) : Promise.resolve(null),
            supRef ? tx.get(supRef) : Promise.resolve(null),
            billRef ? tx.get(billRef) : Promise.resolve(null),
            ...scannedRawRefs.map((ref) => tx.get(ref)),
            ...productionRawRefs.map((ref) => tx.get(ref)),
          ]);
          const scannedRawSnaps = extraRawSnaps.slice(0, scannedRawRefs.length);
          const productionRawSnaps = extraRawSnaps.slice(scannedRawRefs.length);

          if (khataRef && khataSnap?.exists) {
            const kData = khataSnap.data() as KhataEntry;
            tx.update(khataRef, { status: "undone" });
            undoneEntry = { ...kData, status: "undone" };
          }

          switch (record.kind) {
            case "retailer_credit_sale": {
              if (buyerRef && buyerSnap?.exists && record.amount_inr) {
                const b = buyerSnap.data() as Retailer;
                const nextBal = Math.max(0, b.current_balance_inr - record.amount_inr);
                tx.update(buyerRef, {
                  current_balance_inr: nextBal,
                  ...(record.prev_oldest_unpaid_date !== undefined
                    ? { oldest_unpaid_date: record.prev_oldest_unpaid_date }
                    : nextBal === 0
                    ? { oldest_unpaid_date: "" }
                    : {}),
                  ...(record.prev_credit_start_date !== undefined
                    ? { creditStartDate: record.prev_credit_start_date }
                    : nextBal === 0
                    ? { creditStartDate: "" }
                    : {}),
                });
              }
              if (bakedRef && bakedSnap?.exists && record.qty) {
                const i = bakedSnap.data() as BakedProductItem;
                tx.update(
                  bakedRef,
                  buildUndoBakedRestoreFields(
                    record,
                    roundQty3(i.qty_in_stock + record.qty)
                  )
                );
              }
              break;
            }
            case "supplier_stock_in": {
              if (rawRef && rawSnap?.exists && record.qty) {
                const r = rawSnap.data() as RawMaterialItem;
                tx.update(rawRef, {
                  qty_in_stock: Math.max(0, r.qty_in_stock - record.qty),
                });
              }
              if (supRef && supSnap?.exists && record.amount_inr) {
                const s = supSnap.data() as Supplier;
                const nextPayable = Math.max(0, s.pending_payable_inr - record.amount_inr);
                tx.update(supRef, {
                  pending_payable_inr: nextPayable,
                  ...(record.prev_credit_start_date !== undefined
                    ? { creditStartDate: record.prev_credit_start_date }
                    : nextPayable === 0
                    ? { creditStartDate: "" }
                    : {}),
                });
              }
              break;
            }
            case "baked_batch_in": {
              if (bakedRef && bakedSnap?.exists && record.qty) {
                const i = bakedSnap.data() as BakedProductItem;
                tx.update(
                  bakedRef,
                  buildUndoBakedRestoreFields(
                    record,
                    Math.max(0, roundQty3(i.qty_in_stock - record.qty))
                  )
                );
              }
              break;
            }
            case "counter_sale": {
              if (bakedRef && bakedSnap?.exists && record.qty) {
                const i = bakedSnap.data() as BakedProductItem;
                tx.update(
                  bakedRef,
                  buildUndoBakedRestoreFields(
                    record,
                    roundQty3(i.qty_in_stock + record.qty)
                  )
                );
              }
              break;
            }
            case "supplier_payment": {
              if (supRef && supSnap?.exists && record.amount_inr) {
                const s = supSnap.data() as Supplier;
                tx.update(supRef, {
                  pending_payable_inr: s.pending_payable_inr + record.amount_inr,
                  ...(record.prev_credit_start_date
                    ? { creditStartDate: record.prev_credit_start_date }
                    : {}),
                });
              }
              break;
            }
            case "b2b_payment": {
              if (buyerRef && buyerSnap?.exists && record.amount_inr) {
                const b = buyerSnap.data() as Retailer;
                tx.update(buyerRef, {
                  current_balance_inr: b.current_balance_inr + record.amount_inr,
                  ...(record.prev_oldest_unpaid_date
                    ? { oldest_unpaid_date: record.prev_oldest_unpaid_date }
                    : {}),
                  ...(record.prev_credit_start_date
                    ? { creditStartDate: record.prev_credit_start_date }
                    : {}),
                });
              }
              break;
            }
            case "utility_payment": {
              if (billRef && billSnap?.exists) {
                tx.update(billRef, { status: record.prev_bill_status ?? "due" });
              }
              break;
            }
            case "scanned_supplier_challan": {
              for (let idx = 0; idx < scannedRawDeltas.length; idx += 1) {
                const delta = scannedRawDeltas[idx];
                const snap = scannedRawSnaps[idx];
                const ref = scannedRawRefs[idx];
                if (snap?.exists) {
                  const r = snap.data() as RawMaterialItem;
                  if (delta.created_new && r.qty_in_stock <= delta.qty_added) {
                    tx.delete(ref);
                  } else {
                    tx.update(ref, {
                      qty_in_stock: Math.max(0, r.qty_in_stock - delta.qty_added),
                    });
                  }
                }
              }
              if (supRef && supSnap?.exists && record.amount_inr) {
                const s = supSnap.data() as Supplier;
                if (
                  record.supplier_created_new &&
                  s.pending_payable_inr <= record.amount_inr
                ) {
                  tx.delete(supRef);
                } else {
                  const nextPayable = Math.max(
                    0,
                    s.pending_payable_inr - record.amount_inr
                  );
                  tx.update(supRef, {
                    pending_payable_inr: nextPayable,
                    ...(record.prev_credit_start_date !== undefined
                      ? { creditStartDate: record.prev_credit_start_date }
                      : nextPayable === 0
                      ? { creditStartDate: "" }
                      : {}),
                  });
                }
              }
              break;
            }
            case "scanned_utility_bill": {
              if (billRef && billSnap?.exists) {
                if (record.bill_created_new) {
                  tx.delete(billRef);
                } else {
                  tx.update(billRef, {
                    status: record.prev_bill_status ?? "due",
                    ...(record.prev_bill_amount_inr !== undefined
                      ? { amount_inr: record.prev_bill_amount_inr }
                      : {}),
                  });
                }
              }
              break;
            }
            case "production_batch": {
              if (bakedRef && bakedSnap?.exists && record.qty) {
                const b = bakedSnap.data() as BakedProductItem;
                if (record.baked_item_created_new && b.qty_in_stock <= record.qty) {
                  tx.delete(bakedRef);
                } else {
                  tx.update(
                    bakedRef,
                    buildUndoBakedRestoreFields(
                      record,
                      Math.max(0, roundQty3(b.qty_in_stock - record.qty))
                    )
                  );
                }
              }
              for (let idx = 0; idx < productionRawDeltas.length; idx += 1) {
                const delta = productionRawDeltas[idx];
                const snap = productionRawSnaps[idx];
                const ref = productionRawRefs[idx];
                if (snap?.exists && delta.qty_deducted > 0) {
                  const r = snap.data() as RawMaterialItem;
                  tx.update(ref, {
                    qty_in_stock: roundQty3(r.qty_in_stock + delta.qty_deducted),
                  });
                }
              }
              break;
            }
            case "day_end_closeout": {
              if (bakedRef && bakedSnap?.exists && record.qty) {
                const b = bakedSnap.data() as BakedProductItem;
                tx.update(
                  bakedRef,
                  buildUndoBakedRestoreFields(
                    record,
                    roundQty3(b.qty_in_stock + record.qty)
                  )
                );
              }
              if (record.wastage_id) {
                tx.delete(
                  fsDb.collection(COLLECTIONS.wastage_entries).doc(record.wastage_id)
                );
              }
              break;
            }
            case "scanned_expense_slip":
            case "counter_collection": {
              break;
            }
          }

          for (const movId of record.movement_ids ?? []) {
            tx.delete(fsDb.collection(COLLECTIONS.stock_movements).doc(movId));
          }

          tx.set(undoRef, { records });
          return;
        }

        // Fallback when undo_stack is empty: reverse latest committed khata_entries doc
        const khataSnap = await tx.get(fsDb.collection(COLLECTIONS.khata_entries));
        const committed = khataSnap.docs
          .map((d) => d.data() as KhataEntry)
          .filter((e) => e.status === "committed")
          .sort(
            (a, b) =>
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          )
          .pop();

        if (!committed) {
          throw new Error("No committed actions available to undo.");
        }

        const [retSnap, supSnap, billSnap] = await Promise.all([
          tx.get(fsDb.collection(COLLECTIONS.retailers)),
          tx.get(fsDb.collection(COLLECTIONS.suppliers)),
          tx.get(fsDb.collection(COLLECTIONS.utility_bills)),
        ]);

        const khataRef = fsDb.collection(COLLECTIONS.khata_entries).doc(committed.txn_id);
        tx.update(khataRef, { status: "undone" });
        undoneEntry = { ...committed, status: "undone" };

        if (
          committed.category === "retailer_credit_sale" ||
          committed.category === "retailer_payment"
        ) {
          const buyers = retSnap.docs.map((d) => d.data() as Retailer);
          const buyer = findByName(buyers, committed.party_name);
          if (buyer) {
            const nextBal =
              committed.category === "retailer_credit_sale"
                ? Math.max(0, buyer.current_balance_inr - committed.amount_inr)
                : buyer.current_balance_inr + committed.amount_inr;
            tx.update(fsDb.collection(COLLECTIONS.retailers).doc(buyer.buyer_id), {
              current_balance_inr: nextBal,
            });
          }
        } else if (committed.category === "supplier_payment") {
          const suppliers = supSnap.docs.map((d) => d.data() as Supplier);
          const supplier = findByName(suppliers, committed.party_name);
          if (supplier) {
            tx.update(fsDb.collection(COLLECTIONS.suppliers).doc(supplier.supplier_id), {
              pending_payable_inr: supplier.pending_payable_inr + committed.amount_inr,
            });
          }
        } else if (committed.category === "utility_payment") {
          const bills = billSnap.docs.map((d) => d.data() as UtilityBill);
          const bill = findByName(bills, committed.party_name);
          if (bill) {
            tx.update(fsDb.collection(COLLECTIONS.utility_bills).doc(bill.bill_id), {
              status: "due",
            });
          }
        }

        undoneRecord = {
          undo_id: `undo_fallback_${Date.now()}`,
          kind:
            committed.category === "retailer_payment"
              ? "b2b_payment"
              : committed.category === "expense_slip"
              ? "scanned_expense_slip"
              : committed.category,
          summary: `Reversed ${committed.party_name} (${committed.description})`,
          txn_id: committed.txn_id,
          amount_inr: committed.amount_inr,
        };
      });

      const state = await readFirestoreDatabase(fsDb, false);
      return {
        undone_record: undoneRecord,
        undone_entry: undoneEntry,
        state,
      };
    }

    // Local JSON fallback
    const db = await ensureLocalDatabaseFile();
    db.undo_stack = db.undo_stack ?? [];

    const record = db.undo_stack.pop();
    if (record) {
      let undoneEntry: KhataEntry | null = null;

      if (record.txn_id) {
        const found = db.khata_entries.find((e) => e.txn_id === record.txn_id);
        if (found) {
          found.status = "undone";
          undoneEntry = found;
        }
      }

      switch (record.kind) {
        case "retailer_credit_sale": {
          const buyer = db.retailers.find((b) => b.buyer_id === record.buyer_id);
          if (buyer && record.amount_inr) {
            buyer.current_balance_inr = Math.max(
              0,
              buyer.current_balance_inr - record.amount_inr
            );
            if (record.prev_oldest_unpaid_date !== undefined) {
              buyer.oldest_unpaid_date = record.prev_oldest_unpaid_date;
            } else if (buyer.current_balance_inr === 0) {
              buyer.oldest_unpaid_date = "";
            }
            if (record.prev_credit_start_date !== undefined) {
              buyer.creditStartDate = record.prev_credit_start_date;
            } else if (buyer.current_balance_inr === 0) {
              buyer.creditStartDate = "";
            }
          }
          const item = db.baked_products.find((i) => i.item_id === record.item_id);
          if (item && record.qty) {
            applyUndoBakedRestoreLocal(
              item,
              record,
              roundQty3(item.qty_in_stock + record.qty)
            );
          }
          break;
        }
        case "supplier_stock_in": {
          const rawItem = db.raw_materials.find((i) => i.item_id === record.item_id);
          if (rawItem && record.qty) {
            rawItem.qty_in_stock = Math.max(0, rawItem.qty_in_stock - record.qty);
          }
          const supplier = db.suppliers.find((s) => s.supplier_id === record.supplier_id);
          if (supplier && record.amount_inr) {
            supplier.pending_payable_inr = Math.max(
              0,
              supplier.pending_payable_inr - record.amount_inr
            );
            if (record.prev_credit_start_date !== undefined) {
              supplier.creditStartDate = record.prev_credit_start_date;
            } else if (supplier.pending_payable_inr === 0) {
              supplier.creditStartDate = "";
            }
          }
          break;
        }
        case "baked_batch_in": {
          const bakedItem = db.baked_products.find((i) => i.item_id === record.item_id);
          if (bakedItem && record.qty) {
            applyUndoBakedRestoreLocal(
              bakedItem,
              record,
              Math.max(0, roundQty3(bakedItem.qty_in_stock - record.qty))
            );
          }
          break;
        }
        case "counter_sale": {
          const bakedItem = db.baked_products.find((i) => i.item_id === record.item_id);
          if (bakedItem && record.qty) {
            applyUndoBakedRestoreLocal(
              bakedItem,
              record,
              roundQty3(bakedItem.qty_in_stock + record.qty)
            );
          }
          break;
        }
        case "supplier_payment": {
          const supplier = db.suppliers.find((s) => s.supplier_id === record.supplier_id);
          if (supplier && record.amount_inr) {
            supplier.pending_payable_inr += record.amount_inr;
            if (record.prev_credit_start_date) {
              supplier.creditStartDate = record.prev_credit_start_date;
            }
          }
          break;
        }
        case "b2b_payment": {
          const buyer = db.retailers.find((b) => b.buyer_id === record.buyer_id);
          if (buyer && record.amount_inr) {
            buyer.current_balance_inr += record.amount_inr;
            if (record.prev_oldest_unpaid_date) {
              buyer.oldest_unpaid_date = record.prev_oldest_unpaid_date;
            }
            if (record.prev_credit_start_date) {
              buyer.creditStartDate = record.prev_credit_start_date;
            }
          }
          break;
        }
        case "utility_payment": {
          const bill = db.utility_bills.find((b) => b.bill_id === record.bill_id);
          if (bill) {
            bill.status = record.prev_bill_status ?? "due";
          }
          break;
        }
        case "scanned_supplier_challan": {
          for (const delta of record.scanned_raw_deltas ?? []) {
            const idx = db.raw_materials.findIndex(
              (i) => i.item_id === delta.item_id
            );
            if (idx !== -1) {
              const rawItem = db.raw_materials[idx];
              if (
                delta.created_new &&
                rawItem.qty_in_stock <= delta.qty_added
              ) {
                db.raw_materials.splice(idx, 1);
              } else {
                rawItem.qty_in_stock = Math.max(
                  0,
                  rawItem.qty_in_stock - delta.qty_added
                );
              }
            }
          }
          if (record.supplier_id && record.amount_inr) {
            const supIdx = db.suppliers.findIndex(
              (s) => s.supplier_id === record.supplier_id
            );
            if (supIdx !== -1) {
              const sup = db.suppliers[supIdx];
              if (
                record.supplier_created_new &&
                sup.pending_payable_inr <= record.amount_inr
              ) {
                db.suppliers.splice(supIdx, 1);
              } else {
                sup.pending_payable_inr = Math.max(
                  0,
                  sup.pending_payable_inr - record.amount_inr
                );
              }
            }
          }
          break;
        }
        case "scanned_utility_bill": {
          if (record.bill_id) {
            const billIdx = db.utility_bills.findIndex(
              (b) => b.bill_id === record.bill_id
            );
            if (billIdx !== -1) {
              if (record.bill_created_new) {
                db.utility_bills.splice(billIdx, 1);
              } else {
                db.utility_bills[billIdx].status =
                  record.prev_bill_status ?? "due";
                if (record.prev_bill_amount_inr !== undefined) {
                  db.utility_bills[billIdx].amount_inr =
                    record.prev_bill_amount_inr;
                }
              }
            }
          }
          break;
        }
        case "production_batch": {
          if (record.item_id && record.qty) {
            const bakedIdx = db.baked_products.findIndex(
              (b) => b.item_id === record.item_id
            );
            if (bakedIdx !== -1) {
              const baked = db.baked_products[bakedIdx];
              if (
                record.baked_item_created_new &&
                baked.qty_in_stock <= record.qty
              ) {
                db.baked_products.splice(bakedIdx, 1);
              } else {
                applyUndoBakedRestoreLocal(
                  baked,
                  record,
                  Math.max(0, roundQty3(baked.qty_in_stock - record.qty))
                );
              }
            }
          }
          for (const delta of record.production_raw_deltas ?? []) {
            const rawItem = db.raw_materials.find(
              (r) => r.item_id === delta.item_id
            );
            if (rawItem && delta.qty_deducted > 0) {
              rawItem.qty_in_stock = roundQty3(
                rawItem.qty_in_stock + delta.qty_deducted
              );
            }
          }
          break;
        }
        case "day_end_closeout": {
          if (record.item_id && record.qty) {
            const baked = db.baked_products.find(
              (b) => b.item_id === record.item_id
            );
            if (baked) {
              applyUndoBakedRestoreLocal(
                baked,
                record,
                roundQty3(baked.qty_in_stock + record.qty)
              );
            }
          }
          if (record.wastage_id) {
            db.wastage_entries = (db.wastage_entries ?? []).filter(
              (w) => w.id !== record.wastage_id
            );
          }
          break;
        }
        case "scanned_expense_slip":
        case "counter_collection": {
          break;
        }
      }

      if (record.movement_ids && record.movement_ids.length > 0) {
        const toDelete = new Set(record.movement_ids);
        db.stock_movements = (db.stock_movements ?? []).filter(
          (m) => !toDelete.has(m.id)
        );
      }

      await writeLocalDatabase(db);
      return {
        undone_record: record,
        undone_entry: undoneEntry,
        state: db,
      };
    }

    const committed = [...db.khata_entries]
      .reverse()
      .find((entry) => entry.status === "committed");

    if (!committed) {
      throw new Error("No committed actions available to undo.");
    }

    committed.status = "undone";

    if (committed.category === "retailer_credit_sale") {
      const buyer = findByName(db.retailers, committed.party_name);
      if (buyer) {
        buyer.current_balance_inr = Math.max(0, buyer.current_balance_inr - committed.amount_inr);
      }
    } else if (committed.category === "retailer_payment") {
      const buyer = findByName(db.retailers, committed.party_name);
      if (buyer) {
        buyer.current_balance_inr += committed.amount_inr;
      }
    } else if (committed.category === "supplier_payment") {
      const supplier = findByName(db.suppliers, committed.party_name);
      if (supplier) {
        supplier.pending_payable_inr += committed.amount_inr;
      }
    } else if (committed.category === "utility_payment") {
      const bill = findByName(db.utility_bills, committed.party_name);
      if (bill) {
        bill.status = "due";
      }
    }

    await writeLocalDatabase(db);
    return {
      undone_record: {
        undo_id: `undo_fallback_${Date.now()}`,
        kind:
          committed.category === "retailer_payment"
            ? "b2b_payment"
            : committed.category === "expense_slip"
            ? "scanned_expense_slip"
            : committed.category,
        summary: `Reversed ${committed.party_name} (${committed.description})`,
        txn_id: committed.txn_id,
        amount_inr: committed.amount_inr,
      },
      undone_entry: committed,
      state: db,
    };
  });
}

// ============================================================================
// Overnight Order Capture Desk & Morning Briefing
// ============================================================================

export interface CaptureOvernightOrderInput {
  retailerName: string;
  items: { itemName: string; quantity: number }[];
  language?: string;
  source?: OvernightOrderSource;
}

export async function captureOvernightOrder(input: CaptureOvernightOrderInput) {
  return withLock(async () => {
    const retailerInput = input.retailerName?.trim();
    if (!retailerInput) {
      throw new Error("Retailer name is required for an overnight order.");
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new Error("At least one baked product item and quantity is required.");
    }

    const fsDb = getFirestoreClient();
    const db = fsDb
      ? await readFirestoreDatabase(fsDb, true)
      : await ensureLocalDatabaseFile();

    const matchedRetailer = findByName(db.retailers, retailerInput);
    const resolvedRetailerName = matchedRetailer?.name ?? retailerInput;

    const mergedByItemId = new Map<string, OvernightOrderItem>();
    for (const rawLine of input.items) {
      const qty = Number(rawLine.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error(`Invalid quantity (${rawLine.quantity}) for "${rawLine.itemName}".`);
      }
      const baked = findByName(db.baked_products, rawLine.itemName);
      if (!baked) {
        throw new Error(
          `Baked product "${rawLine.itemName}" not found. Available baked products: ${db.baked_products
            .map((p) => p.name)
            .join(", ")}.`
        );
      }
      const existingLine = mergedByItemId.get(baked.item_id);
      if (existingLine) {
        existingLine.quantity += Math.round(qty);
      } else {
        mergedByItemId.set(baked.item_id, {
          itemName: baked.name,
          quantity: Math.round(qty),
          unit: baked.unit,
          unitPrice: baked.selling_price_inr,
        });
      }
    }

    const resolvedItems = Array.from(mergedByItemId.values());
    const totalAmount = resolvedItems.reduce(
      (sum, item) => sum + Math.round(item.quantity * item.unitPrice),
      0
    );

    const order: OvernightOrder = {
      id: `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      retailerName: resolvedRetailerName,
      items: resolvedItems,
      totalAmount,
      language: input.language?.trim() || "en-IN",
      source: input.source === "desk" ? "desk" : "voice",
      status: "pending_morning",
      createdAt: new Date().toISOString(),
    };

    if (fsDb) {
      await fsDb
        .collection(COLLECTIONS.overnight_orders)
        .doc(order.id)
        .set({ ...order });
      const state = await readFirestoreDatabase(fsDb, false);
      const pendingCount = state.overnight_orders.filter(
        (o) => o.status === "pending_morning"
      ).length;
      return { order, pendingCount, state };
    }

    db.overnight_orders.unshift(order);
    await writeLocalDatabase(db);
    const pendingCount = db.overnight_orders.filter(
      (o) => o.status === "pending_morning"
    ).length;
    return { order, pendingCount, state: db };
  });
}

export interface MorningBriefingAggregatedItem {
  itemName: string;
  totalQuantity: number;
  unit: BakedProductUnit;
  unitPrice: number;
  subtotalInr: number;
  currentStock: number;
  sellableQuantity: number;
  expiredQuantity: number;
  totalPhysicalStock: number;
  isReady: boolean;
  shortfall: number;
  expiredWarning: string | null;
}

export async function getMorningBriefing() {
  const db = await getBakeryState();
  const nowMs = Date.now();
  const businessDateIst = getIstDateKey(new Date(nowMs));
  const pendingOrders = db.overnight_orders.filter(
    (o) => o.status === "pending_morning"
  );

  const itemTotals = new Map<string, MorningBriefingAggregatedItem>();
  let totalPieces = 0;
  let totalAmountInr = 0;

  for (const order of pendingOrders) {
    totalAmountInr += order.totalAmount;
    for (const line of order.items) {
      totalPieces += line.quantity;
      const baked = findByName(db.baked_products, line.itemName);
      const key = baked?.name ?? line.itemName;
      const stock = baked ? computeBakedProductStock(baked, nowMs) : null;
      const sellableQuantity = stock?.sellableQuantity ?? 0;
      const expiredQuantity = stock?.expiredQuantity ?? 0;
      const totalPhysicalStock = stock?.totalQuantity ?? 0;
      const expiredWarning =
        expiredQuantity > 0
          ? `${expiredQuantity} expired units awaiting Day-End Wastage Closeout`
          : null;

      const existing = itemTotals.get(key);
      if (existing) {
        existing.totalQuantity += line.quantity;
        existing.subtotalInr += Math.round(line.quantity * line.unitPrice);
        existing.shortfall = Math.max(0, existing.totalQuantity - sellableQuantity);
        existing.isReady = sellableQuantity >= existing.totalQuantity && existing.totalQuantity > 0;
      } else {
        itemTotals.set(key, {
          itemName: key,
          totalQuantity: line.quantity,
          unit: line.unit,
          unitPrice: line.unitPrice,
          subtotalInr: Math.round(line.quantity * line.unitPrice),
          currentStock: sellableQuantity,
          sellableQuantity,
          expiredQuantity,
          totalPhysicalStock,
          isReady: sellableQuantity >= line.quantity && line.quantity > 0,
          shortfall: Math.max(0, line.quantity - sellableQuantity),
          expiredWarning,
        });
      }
    }
  }

  const aggregatedItems = Array.from(itemTotals.values());
  const expiredAlerts = aggregatedItems
    .filter((i) => i.expiredQuantity > 0)
    .map(
      (i) =>
        `${i.itemName}: ${i.sellableQuantity} sellable units (${i.expiredQuantity} expired units awaiting Day-End Wastage Closeout).`
    );

  return {
    businessDateIst,
    pendingOrderCount: pendingOrders.length,
    totalPieces,
    totalAmountInr,
    hasStockShortfall: aggregatedItems.some((i) => i.shortfall > 0),
    hasExpiredConflict: expiredAlerts.length > 0,
    expiredAlerts,
    aggregatedItems,
    orders: pendingOrders,
    state: db,
  };
}

export async function dispatchOvernightOrders() {
  return withLock(async () => {
    const fsDb = getFirestoreClient();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (fsDb) {
      let dispatchedOrders: OvernightOrder[] = [];
      let totalPieces = 0;
      let totalAmountInr = 0;

      await fsDb.runTransaction(async (tx) => {
        const [overnightSnap, bakedSnap, retSnap] = await Promise.all([
          tx.get(fsDb.collection(COLLECTIONS.overnight_orders)),
          tx.get(fsDb.collection(COLLECTIONS.baked_products)),
          tx.get(fsDb.collection(COLLECTIONS.retailers)),
        ]);

        const pendingOrders = overnightSnap.docs
          .map((d) => d.data() as OvernightOrder)
          .filter((o) => o.status === "pending_morning");

        if (pendingOrders.length === 0) {
          dispatchedOrders = [];
          return;
        }

        const bakedList = bakedSnap.docs.map((d) => d.data() as BakedProductItem);
        const retailerList = retSnap.docs.map((d) => d.data() as Retailer);

        const qtyNeededByItemId = new Map<string, number>();
        for (const order of pendingOrders) {
          totalAmountInr += order.totalAmount;
          for (const line of order.items) {
            totalPieces += line.quantity;
            const baked = findByName(bakedList, line.itemName);
            if (!baked) {
              throw new Error(`Baked product "${line.itemName}" not found in inventory.`);
            }
            qtyNeededByItemId.set(
              baked.item_id,
              (qtyNeededByItemId.get(baked.item_id) ?? 0) + line.quantity
            );
          }
        }

        for (const [itemId, needed] of qtyNeededByItemId.entries()) {
          const baked = bakedList.find((b) => b.item_id === itemId)!;
          const stock = computeBakedProductStock(baked, nowMs);
          if (stock.sellableQuantity < needed) {
            throw new Error(
              stock.hasExpiredStock
                ? `Blocked dispatch for ${baked.name}: ${stock.sellableQuantity} sellable units (${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout; need ${needed} ${baked.unit}).`
                : `Insufficient sellable baked stock for ${baked.name}: need ${needed} ${baked.unit}, only ${stock.sellableQuantity} sellable units in stock.`
            );
          }
        }

        // Deduct sellable baked product stock (excluding expired batches)
        for (const [itemId, needed] of qtyNeededByItemId.entries()) {
          const baked = bakedList.find((b) => b.item_id === itemId)!;
          const updatedBaked = deductSellableStockFromItem(baked, needed, nowMs);
          tx.update(
            fsDb.collection(COLLECTIONS.baked_products).doc(itemId),
            buildBakedStockUpdatePayload(updatedBaked)
          );
        }

        // Group retailer credit balance updates (existing or new retailer)
        const pendingRetailerDeltas = new Map<
          string,
          { existing?: Retailer; newName?: string; delta: number }
        >();

        for (let idx = 0; idx < pendingOrders.length; idx++) {
          const order = pendingOrders[idx];
          const existingRetailer = findByName(retailerList, order.retailerName);
          const key = existingRetailer
            ? existingRetailer.buyer_id
            : `new:${normalizeText(order.retailerName)}`;

          const entry = pendingRetailerDeltas.get(key);
          if (entry) {
            entry.delta += order.totalAmount;
          } else {
            pendingRetailerDeltas.set(key, {
              existing: existingRetailer,
              newName: order.retailerName,
              delta: order.totalAmount,
            });
          }

          const itemDesc = order.items
            .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
            .join(", ");
          const khataEntry: KhataEntry = {
            txn_id: `txn_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            direction: "out",
            category: "retailer_credit_sale",
            party_name: existingRetailer?.name ?? order.retailerName,
            description: `Morning dispatch (Overnight): ${itemDesc}`,
            amount_inr: order.totalAmount,
            payment_mode: "Credit",
            status: "committed",
            created_at: nowIso,
          };

          tx.set(
            fsDb.collection(COLLECTIONS.khata_entries).doc(khataEntry.txn_id),
            { ...khataEntry }
          );
          for (let lineIdx = 0; lineIdx < order.items.length; lineIdx++) {
            const line = order.items[lineIdx];
            const matchedBaked = findByName(bakedList, line.itemName);
            const mov = createStockMovementRecord({
              id: `mov_${Date.now()}_${idx}_${lineIdx}_${Math.random().toString(36).slice(2, 5)}`,
              timestamp: nowIso,
              category: "baked_product",
              direction: "OUT",
              channel: "Overnight Order Dispatch",
              partyName: existingRetailer?.name ?? order.retailerName,
              itemName: matchedBaked?.name ?? line.itemName,
              quantity: line.quantity,
              unit: line.unit,
              amountInr: Math.round(line.quantity * line.unitPrice),
            });
            tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(mov.id), {
              ...mov,
            });
          }
          tx.update(fsDb.collection(COLLECTIONS.overnight_orders).doc(order.id), {
            status: "dispatched",
          });
        }

        for (const [, info] of pendingRetailerDeltas.entries()) {
          if (info.existing) {
            const b = info.existing;
            const shouldResetStart =
              b.current_balance_inr <= 0 || !b.creditStartDate;
            tx.update(fsDb.collection(COLLECTIONS.retailers).doc(b.buyer_id), {
              current_balance_inr: b.current_balance_inr + info.delta,
              creditPeriodDays:
                b.creditPeriodDays ??
                b.credit_cycle_days ??
                DEFAULT_CREDIT_PERIOD_DAYS,
              creditStartDate: shouldResetStart ? nowIso : b.creditStartDate,
              oldest_unpaid_date:
                b.current_balance_inr <= 0 ? nowIso : b.oldest_unpaid_date,
            });
          } else if (info.newName) {
            const slug = normalizeText(info.newName).replace(/\s+/g, "_").slice(0, 24);
            const buyerId = `buy_${slug || "retailer"}_${Date.now().toString(36)}`;
            const newRetailer: Retailer = {
              buyer_id: buyerId,
              name: info.newName,
              credit_limit_inr: 10000,
              credit_cycle_days: 15,
              current_balance_inr: info.delta,
              oldest_unpaid_date: nowIso,
              creditPeriodDays: DEFAULT_CREDIT_PERIOD_DAYS,
              creditStartDate: nowIso,
            };
            tx.set(fsDb.collection(COLLECTIONS.retailers).doc(buyerId), {
              ...newRetailer,
            });
          }
        }

        dispatchedOrders = pendingOrders.map((o) => ({
          ...o,
          status: "dispatched" as const,
        }));
      });

      const state = await readFirestoreDatabase(fsDb, false);
      return {
        dispatchedCount: dispatchedOrders.length,
        totalPieces,
        totalAmountInr,
        dispatchedOrders,
        state,
      };
    }

    // Local JSON fallback
    const db = await ensureLocalDatabaseFile();
    const pendingOrders = db.overnight_orders.filter(
      (o) => o.status === "pending_morning"
    );
    if (pendingOrders.length === 0) {
      return {
        dispatchedCount: 0,
        totalPieces: 0,
        totalAmountInr: 0,
        dispatchedOrders: [] as OvernightOrder[],
        state: db,
      };
    }

    const qtyNeededByItemId = new Map<string, number>();
    let totalPieces = 0;
    let totalAmountInr = 0;

    for (const order of pendingOrders) {
      totalAmountInr += order.totalAmount;
      for (const line of order.items) {
        totalPieces += line.quantity;
        const baked = findByName(db.baked_products, line.itemName);
        if (!baked) {
          throw new Error(`Baked product "${line.itemName}" not found in inventory.`);
        }
        qtyNeededByItemId.set(
          baked.item_id,
          (qtyNeededByItemId.get(baked.item_id) ?? 0) + line.quantity
        );
      }
    }

    for (const [itemId, needed] of qtyNeededByItemId.entries()) {
      const baked = db.baked_products.find((b) => b.item_id === itemId)!;
      const stock = computeBakedProductStock(baked, nowMs);
      if (stock.sellableQuantity < needed) {
        throw new Error(
          stock.hasExpiredStock
            ? `Blocked dispatch for ${baked.name}: ${stock.sellableQuantity} sellable units (${stock.expiredQuantity} expired units awaiting Day-End Wastage Closeout; need ${needed} ${baked.unit}).`
            : `Insufficient sellable baked stock for ${baked.name}: need ${needed} ${baked.unit}, only ${stock.sellableQuantity} sellable units in stock.`
        );
      }
    }

    for (const [itemId, needed] of qtyNeededByItemId.entries()) {
      const baked = db.baked_products.find((b) => b.item_id === itemId)!;
      Object.assign(baked, deductSellableStockFromItem(baked, needed, nowMs));
    }

    const dispatchedOrders: OvernightOrder[] = [];
    for (let idx = 0; idx < pendingOrders.length; idx++) {
      const order = pendingOrders[idx];
      let retailer = findByName(db.retailers, order.retailerName);
      if (!retailer) {
        const slug = normalizeText(order.retailerName).replace(/\s+/g, "_").slice(0, 24);
        retailer = {
          buyer_id: `buy_${slug || "retailer"}_${Date.now().toString(36)}`,
          name: order.retailerName,
          credit_limit_inr: 10000,
          credit_cycle_days: 15,
          current_balance_inr: 0,
          oldest_unpaid_date: nowIso,
          creditPeriodDays: DEFAULT_CREDIT_PERIOD_DAYS,
          creditStartDate: nowIso,
        };
        db.retailers.push(retailer);
      }
      if (retailer.current_balance_inr <= 0 || !retailer.creditStartDate) {
        retailer.oldest_unpaid_date = nowIso;
        retailer.creditStartDate = nowIso;
      }
      retailer.creditPeriodDays =
        retailer.creditPeriodDays ??
        retailer.credit_cycle_days ??
        DEFAULT_CREDIT_PERIOD_DAYS;
      retailer.current_balance_inr += order.totalAmount;

      const itemDesc = order.items
        .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
        .join(", ");
      db.khata_entries.push({
        txn_id: `txn_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        direction: "out",
        category: "retailer_credit_sale",
        party_name: retailer.name,
        description: `Morning dispatch (Overnight): ${itemDesc}`,
        amount_inr: order.totalAmount,
        payment_mode: "Credit",
        status: "committed",
        created_at: nowIso,
      });

      db.stock_movements = db.stock_movements ?? [];
      for (let lineIdx = 0; lineIdx < order.items.length; lineIdx++) {
        const line = order.items[lineIdx];
        const matchedBaked = findByName(db.baked_products, line.itemName);
        db.stock_movements.unshift(
          createStockMovementRecord({
            id: `mov_${Date.now()}_${idx}_${lineIdx}_${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowIso,
            category: "baked_product",
            direction: "OUT",
            channel: "Overnight Order Dispatch",
            partyName: retailer.name,
            itemName: matchedBaked?.name ?? line.itemName,
            quantity: line.quantity,
            unit: line.unit,
            amountInr: Math.round(line.quantity * line.unitPrice),
          })
        );
      }

      order.status = "dispatched";
      dispatchedOrders.push(order);
    }

    await writeLocalDatabase(db);
    return {
      dispatchedCount: dispatchedOrders.length,
      totalPieces,
      totalAmountInr,
      dispatchedOrders,
      state: db,
    };
  });
}

// ============================================================================
// Multimodal Bill & Slip Scanner Commit
// ============================================================================

export interface CommitScannedBillInput {
  documentType: ScannedBillDocType;
  partyOrBillerName: string;
  billDate?: string;
  items: ScannedBillLineItem[];
  totalAmountInr: number;
  markAsPaid?: boolean;
  paymentMode?: KhataPaymentMode;
  confidenceNotes?: string;
}

function normalizeRawMaterialUnit(rawUnit: string): RawMaterialUnit {
  const u = normalizeText(rawUnit);
  if (u.includes("bag") || u.includes("sack") || u.includes("bor")) return "bag";
  if (
    u.includes("tin") ||
    u.includes("can") ||
    u.includes("jar") ||
    u.includes("ltr") ||
    u === "l"
  ) {
    return "tin";
  }
  return "kg";
}

function normalizeBillDateIso(rawDate?: string): string {
  const trimmed = rawDate?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (trimmed) {
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  return daysFromToday(7).slice(0, 10);
}

export async function commitScannedBill(input: CommitScannedBillInput) {
  return withLock(async () => {
    const partyName = input.partyOrBillerName?.trim();
    if (!partyName) {
      throw new Error("Party or biller name is required before posting.");
    }

    const validItems = (input.items ?? []).filter(
      (item) =>
        item &&
        typeof item.name === "string" &&
        item.name.trim() !== "" &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0
    );

    const computedItemsTotal = Math.round(
      validItems.reduce(
        (sum, item) =>
          sum +
          (Number.isFinite(item.lineTotal) && item.lineTotal > 0
            ? item.lineTotal
            : item.quantity * (item.unitPrice || 0)),
        0
      )
    );

    const finalTotalInr = Math.round(
      Number.isFinite(input.totalAmountInr) && input.totalAmountInr > 0
        ? input.totalAmountInr
        : computedItemsTotal
    );

    if (finalTotalInr <= 0) {
      throw new Error("Total bill amount must be greater than ₹0.");
    }

    const nowIso = new Date().toISOString();
    const billDateIso = normalizeBillDateIso(input.billDate);
    const fsDb = getFirestoreClient();

    if (input.documentType === "supplier_challan") {
      const restockItems = validItems.filter(
        (item) => item.inventoryCategory !== "non_inventory"
      );
      const itemSummary =
        validItems
          .map((i) => `${i.quantity} ${i.unit || "unit"} ${i.name.trim()}`)
          .join(", ") || `${partyName} challan`;
      const paymentMode: KhataPaymentMode = input.paymentMode ?? "Credit";

      if (fsDb) {
        let updatedSupplier!: Supplier;
        let supplierCreatedNew = false;
        let khataEntry!: KhataEntry;
        let updatedRawItems: RawMaterialItem[] = [];
        let createdRawCount = 0;

        await fsDb.runTransaction(async (tx) => {
          const [rawSnap, supSnap, undoSnap] = await Promise.all([
            tx.get(fsDb.collection(COLLECTIONS.raw_materials)),
            tx.get(fsDb.collection(COLLECTIONS.suppliers)),
            tx.get(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID)),
          ]);

          const rawMaterials = rawSnap.docs.map(
            (d) => d.data() as RawMaterialItem
          );
          const suppliers = supSnap.docs.map((d) => d.data() as Supplier);
          const existingUndo =
            (undoSnap.data() as { records?: UndoRecord[] } | undefined)
              ?.records ?? [];

          const deltaMap = new Map<
            string,
            {
              item: RawMaterialItem;
              qtyAdded: number;
              createdNew: boolean;
            }
          >();

          for (let idx = 0; idx < restockItems.length; idx += 1) {
            const line = restockItems[idx];
            const cleanName = line.name.trim();
            const matchedExisting = findByName(rawMaterials, cleanName);

            if (matchedExisting) {
              const prevEntry = deltaMap.get(matchedExisting.item_id);
              if (prevEntry) {
                prevEntry.qtyAdded += line.quantity;
                prevEntry.item = {
                  ...prevEntry.item,
                  qty_in_stock: prevEntry.item.qty_in_stock + line.quantity,
                };
              } else {
                deltaMap.set(matchedExisting.item_id, {
                  item: {
                    ...matchedExisting,
                    qty_in_stock: matchedExisting.qty_in_stock + line.quantity,
                  },
                  qtyAdded: line.quantity,
                  createdNew: false,
                });
              }
            } else {
              const slug = normalizeText(cleanName)
                .replace(/\s+/g, "_")
                .slice(0, 24);
              const newId = `raw_${slug || "item"}_${Date.now().toString(36)}_${idx}`;
              const unitCost = Math.round(
                line.unitPrice > 0
                  ? line.unitPrice
                  : line.lineTotal > 0
                  ? line.lineTotal / Math.max(1, line.quantity)
                  : 0
              );
              const newRaw: RawMaterialItem = {
                item_id: newId,
                name: cleanName,
                unit: normalizeRawMaterialUnit(line.unit || "kg"),
                qty_in_stock: line.quantity,
                purchase_cost_inr: unitCost,
                low_stock_threshold: Math.max(1, Math.round(line.quantity * 0.25)),
                preferred_supplier: partyName,
              };
              rawMaterials.push(newRaw);
              deltaMap.set(newId, {
                item: newRaw,
                qtyAdded: line.quantity,
                createdNew: true,
              });
              createdRawCount += 1;
            }
          }

          const matchedSupplier = findByName(suppliers, partyName);
          let prevSupStartDate = "";
          if (matchedSupplier) {
            prevSupStartDate = matchedSupplier.creditStartDate ?? "";
            const shouldResetStart =
              matchedSupplier.pending_payable_inr <= 0 ||
              !matchedSupplier.creditStartDate;
            const nextSupStart = shouldResetStart
              ? nowIso
              : matchedSupplier.creditStartDate;
            const nextSupPeriod =
              matchedSupplier.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS;
            updatedSupplier = {
              ...matchedSupplier,
              pending_payable_inr:
                matchedSupplier.pending_payable_inr + finalTotalInr,
              creditPeriodDays: nextSupPeriod,
              creditStartDate: nextSupStart,
            };
            tx.update(
              fsDb
                .collection(COLLECTIONS.suppliers)
                .doc(matchedSupplier.supplier_id),
              {
                pending_payable_inr: updatedSupplier.pending_payable_inr,
                creditPeriodDays: nextSupPeriod,
                creditStartDate: nextSupStart,
              }
            );
          } else {
            supplierCreatedNew = true;
            const slug = normalizeText(partyName)
              .replace(/\s+/g, "_")
              .slice(0, 24);
            const supplierId = `sup_${slug || "vendor"}_${Date.now().toString(36)}`;
            updatedSupplier = {
              supplier_id: supplierId,
              name: partyName,
              items_supplied:
                validItems
                  .map((i) => i.name.trim())
                  .slice(0, 3)
                  .join(" & ") || "Raw Materials",
              phone: "On Invoice",
              pending_payable_inr: finalTotalInr,
              creditPeriodDays: DEFAULT_CREDIT_PERIOD_DAYS,
              creditStartDate: nowIso,
            };
            tx.set(
              fsDb.collection(COLLECTIONS.suppliers).doc(supplierId),
              { ...updatedSupplier }
            );
          }

          for (const [, entry] of deltaMap.entries()) {
            const ref = fsDb
              .collection(COLLECTIONS.raw_materials)
              .doc(entry.item.item_id);
            if (entry.createdNew) {
              tx.set(ref, { ...entry.item });
            } else {
              tx.update(ref, { qty_in_stock: entry.item.qty_in_stock });
            }
          }

          updatedRawItems = Array.from(deltaMap.values()).map((d) => d.item);

          khataEntry = {
            txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            direction: "out",
            category: "supplier_payment",
            party_name: updatedSupplier.name,
            description: `Scanned challan (${billDateIso}): ${itemSummary}`,
            amount_inr: finalTotalInr,
            payment_mode: paymentMode,
            status: "committed",
            created_at: nowIso,
          };
          tx.set(
            fsDb.collection(COLLECTIONS.khata_entries).doc(khataEntry.txn_id),
            { ...khataEntry }
          );

          const scannedMovements: StockMovement[] = restockItems.map((line, idx) => {
            const matched = findByName(rawMaterials, line.name.trim());
            const lineAmt = Math.round(
              line.lineTotal > 0 ? line.lineTotal : line.unitPrice * line.quantity
            );
            return createStockMovementRecord({
              id: `mov_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
              timestamp: nowIso,
              category: "raw_material",
              direction: "IN",
              channel: "Scanned Bill Restock",
              partyName: updatedSupplier.name,
              itemName: matched?.name ?? line.name.trim(),
              quantity: line.quantity,
              unit: normalizeRawMaterialUnit(line.unit || "kg"),
              amountInr: lineAmt,
            });
          });
          for (const mov of scannedMovements) {
            tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(mov.id), {
              ...mov,
            });
          }

          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "scanned_supplier_challan",
            summary: `Reversed scanned challan from ${updatedSupplier.name} (₹${finalTotalInr.toLocaleString("en-IN")})`,
            txn_id: khataEntry.txn_id,
            supplier_id: updatedSupplier.supplier_id,
            supplier_created_new: supplierCreatedNew,
            prev_credit_start_date: prevSupStartDate,
            amount_inr: finalTotalInr,
            movement_ids: scannedMovements.map((m) => m.id),
            scanned_raw_deltas: Array.from(deltaMap.values()).map((d) => ({
              item_id: d.item.item_id,
              qty_added: d.qtyAdded,
              created_new: d.createdNew,
            })),
          };
          tx.set(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID), {
            records: [...existingUndo, undoRecord],
          });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          documentType: input.documentType,
          partyOrBillerName: updatedSupplier.name,
          totalAmountInr: finalTotalInr,
          restockedCount: updatedRawItems.length,
          createdRawCount,
          restockedItems: updatedRawItems,
          supplier: updatedSupplier,
          khataEntry,
          state,
        };
      }

      // Local JSON fallback for supplier_challan
      const db = await ensureLocalDatabaseFile();
      db.undo_stack = db.undo_stack ?? [];
      const scannedDeltas: ScannedRawDelta[] = [];
      const updatedRawItems: RawMaterialItem[] = [];
      let createdRawCount = 0;

      for (let idx = 0; idx < restockItems.length; idx += 1) {
        const line = restockItems[idx];
        const cleanName = line.name.trim();
        const existingRaw = findByName(db.raw_materials, cleanName);
        if (existingRaw) {
          existingRaw.qty_in_stock += line.quantity;
          updatedRawItems.push(existingRaw);
          const prevDelta = scannedDeltas.find(
            (d) => d.item_id === existingRaw.item_id
          );
          if (prevDelta) {
            prevDelta.qty_added += line.quantity;
          } else {
            scannedDeltas.push({
              item_id: existingRaw.item_id,
              qty_added: line.quantity,
              created_new: false,
            });
          }
        } else {
          const slug = normalizeText(cleanName)
            .replace(/\s+/g, "_")
            .slice(0, 24);
          const newId = `raw_${slug || "item"}_${Date.now().toString(36)}_${idx}`;
          const unitCost = Math.round(
            line.unitPrice > 0
              ? line.unitPrice
              : line.lineTotal > 0
              ? line.lineTotal / Math.max(1, line.quantity)
              : 0
          );
          const newRaw: RawMaterialItem = {
            item_id: newId,
            name: cleanName,
            unit: normalizeRawMaterialUnit(line.unit || "kg"),
            qty_in_stock: line.quantity,
            purchase_cost_inr: unitCost,
            low_stock_threshold: Math.max(1, Math.round(line.quantity * 0.25)),
            preferred_supplier: partyName,
          };
          db.raw_materials.push(newRaw);
          updatedRawItems.push(newRaw);
          scannedDeltas.push({
            item_id: newId,
            qty_added: line.quantity,
            created_new: true,
          });
          createdRawCount += 1;
        }
      }

      let supplier = findByName(db.suppliers, partyName);
      let supplierCreatedNew = false;
      let prevSupStartDate = "";
      if (supplier) {
        prevSupStartDate = supplier.creditStartDate ?? "";
        if (supplier.pending_payable_inr <= 0 || !supplier.creditStartDate) {
          supplier.creditStartDate = nowIso;
        }
        supplier.creditPeriodDays =
          supplier.creditPeriodDays ?? DEFAULT_CREDIT_PERIOD_DAYS;
        supplier.pending_payable_inr += finalTotalInr;
      } else {
        supplierCreatedNew = true;
        const slug = normalizeText(partyName)
          .replace(/\s+/g, "_")
          .slice(0, 24);
        supplier = {
          supplier_id: `sup_${slug || "vendor"}_${Date.now().toString(36)}`,
          name: partyName,
          items_supplied:
            validItems
              .map((i) => i.name.trim())
              .slice(0, 3)
              .join(" & ") || "Raw Materials",
          phone: "On Invoice",
          pending_payable_inr: finalTotalInr,
          creditPeriodDays: DEFAULT_CREDIT_PERIOD_DAYS,
          creditStartDate: nowIso,
        };
        db.suppliers.push(supplier);
      }

      const khataEntry: KhataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "out",
        category: "supplier_payment",
        party_name: supplier.name,
        description: `Scanned challan (${billDateIso}): ${itemSummary}`,
        amount_inr: finalTotalInr,
        payment_mode: paymentMode,
        status: "committed",
        created_at: nowIso,
      };
      db.khata_entries.push(khataEntry);
      const scannedMovements: StockMovement[] = restockItems.map((line, idx) => {
        const matched = findByName(db.raw_materials, line.name.trim());
        const lineAmt = Math.round(
          line.lineTotal > 0 ? line.lineTotal : line.unitPrice * line.quantity
        );
        return createStockMovementRecord({
          id: `mov_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowIso,
          category: "raw_material",
          direction: "IN",
          channel: "Scanned Bill Restock",
          partyName: supplier.name,
          itemName: matched?.name ?? line.name.trim(),
          quantity: line.quantity,
          unit: normalizeRawMaterialUnit(line.unit || "kg"),
          amountInr: lineAmt,
        });
      });
      db.stock_movements = db.stock_movements ?? [];
      db.stock_movements.unshift(...scannedMovements);

      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "scanned_supplier_challan",
        summary: `Reversed scanned challan from ${supplier.name} (₹${finalTotalInr.toLocaleString("en-IN")})`,
        txn_id: khataEntry.txn_id,
        supplier_id: supplier.supplier_id,
        supplier_created_new: supplierCreatedNew,
        prev_credit_start_date: prevSupStartDate,
        amount_inr: finalTotalInr,
        movement_ids: scannedMovements.map((m) => m.id),
        scanned_raw_deltas: scannedDeltas,
      });

      await writeLocalDatabase(db);
      return {
        documentType: input.documentType,
        partyOrBillerName: supplier.name,
        totalAmountInr: finalTotalInr,
        restockedCount: updatedRawItems.length,
        createdRawCount,
        restockedItems: updatedRawItems,
        supplier,
        khataEntry,
        state: db,
      };
    }

    if (input.documentType === "utility_bill") {
      const markAsPaid = Boolean(input.markAsPaid);
      const nextStatus: UtilityBillStatus = markAsPaid ? "paid" : "due";
      const paymentMode: KhataPaymentMode = input.paymentMode ?? "UPI";

      if (fsDb) {
        let savedBill!: UtilityBill;
        let khataEntry: KhataEntry | null = null;

        await fsDb.runTransaction(async (tx) => {
          const [billSnap, undoSnap] = await Promise.all([
            tx.get(fsDb.collection(COLLECTIONS.utility_bills)),
            tx.get(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID)),
          ]);

          const bills = billSnap.docs.map((d) => d.data() as UtilityBill);
          const existingUndo =
            (undoSnap.data() as { records?: UndoRecord[] } | undefined)
              ?.records ?? [];

          const existingBill = findByName(bills, partyName);
          let billCreatedNew = false;
          let prevStatus: UtilityBillStatus | undefined;
          let prevAmount: number | undefined;

          if (existingBill) {
            prevStatus = existingBill.status;
            prevAmount = existingBill.amount_inr;
            savedBill = {
              ...existingBill,
              amount_inr: finalTotalInr,
              due_date: billDateIso,
              status: nextStatus,
            };
            tx.update(
              fsDb
                .collection(COLLECTIONS.utility_bills)
                .doc(existingBill.bill_id),
              {
                amount_inr: finalTotalInr,
                due_date: billDateIso,
                status: nextStatus,
              }
            );
          } else {
            billCreatedNew = true;
            const slug = normalizeText(partyName)
              .replace(/\s+/g, "_")
              .slice(0, 24);
            savedBill = {
              bill_id: `bill_${slug || "utility"}_${Date.now().toString(36)}`,
              name: partyName,
              amount_inr: finalTotalInr,
              due_date: billDateIso,
              status: nextStatus,
            };
            tx.set(
              fsDb.collection(COLLECTIONS.utility_bills).doc(savedBill.bill_id),
              { ...savedBill }
            );
          }

          if (markAsPaid) {
            khataEntry = {
              txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              direction: "out",
              category: "utility_payment",
              party_name: savedBill.name,
              description: `Scanned utility bill paid (${billDateIso}) — ${savedBill.name}`,
              amount_inr: finalTotalInr,
              payment_mode: paymentMode,
              status: "committed",
              created_at: nowIso,
            };
            tx.set(
              fsDb.collection(COLLECTIONS.khata_entries).doc(khataEntry.txn_id),
              { ...khataEntry }
            );
          }

          const undoRecord: UndoRecord = {
            undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "scanned_utility_bill",
            summary: `Reversed scanned utility bill for ${savedBill.name} (₹${finalTotalInr.toLocaleString("en-IN")})`,
            ...(khataEntry ? { txn_id: khataEntry.txn_id } : {}),
            bill_id: savedBill.bill_id,
            bill_created_new: billCreatedNew,
            prev_bill_status: prevStatus,
            prev_bill_amount_inr: prevAmount,
            amount_inr: finalTotalInr,
          };
          tx.set(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID), {
            records: [...existingUndo, undoRecord],
          });
        });

        const state = await readFirestoreDatabase(fsDb, false);
        return {
          documentType: input.documentType,
          partyOrBillerName: savedBill.name,
          totalAmountInr: finalTotalInr,
          bill: savedBill,
          khataEntry,
          state,
        };
      }

      // Local JSON fallback for utility_bill
      const db = await ensureLocalDatabaseFile();
      db.undo_stack = db.undo_stack ?? [];
      let bill = findByName(db.utility_bills, partyName);
      let billCreatedNew = false;
      let prevStatus: UtilityBillStatus | undefined;
      let prevAmount: number | undefined;

      if (bill) {
        prevStatus = bill.status;
        prevAmount = bill.amount_inr;
        bill.amount_inr = finalTotalInr;
        bill.due_date = billDateIso;
        bill.status = nextStatus;
      } else {
        billCreatedNew = true;
        const slug = normalizeText(partyName)
          .replace(/\s+/g, "_")
          .slice(0, 24);
        bill = {
          bill_id: `bill_${slug || "utility"}_${Date.now().toString(36)}`,
          name: partyName,
          amount_inr: finalTotalInr,
          due_date: billDateIso,
          status: nextStatus,
        };
        db.utility_bills.push(bill);
      }

      let khataEntry: KhataEntry | null = null;
      if (markAsPaid) {
        khataEntry = {
          txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          direction: "out",
          category: "utility_payment",
          party_name: bill.name,
          description: `Scanned utility bill paid (${billDateIso}) — ${bill.name}`,
          amount_inr: finalTotalInr,
          payment_mode: paymentMode,
          status: "committed",
          created_at: nowIso,
        };
        db.khata_entries.push(khataEntry);
      }

      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "scanned_utility_bill",
        summary: `Reversed scanned utility bill for ${bill.name} (₹${finalTotalInr.toLocaleString("en-IN")})`,
        ...(khataEntry ? { txn_id: khataEntry.txn_id } : {}),
        bill_id: bill.bill_id,
        bill_created_new: billCreatedNew,
        prev_bill_status: prevStatus,
        prev_bill_amount_inr: prevAmount,
        amount_inr: finalTotalInr,
      });

      await writeLocalDatabase(db);
      return {
        documentType: input.documentType,
        partyOrBillerName: bill.name,
        totalAmountInr: finalTotalInr,
        bill,
        khataEntry,
        state: db,
      };
    }

    // expense_slip -> Record outgoing Khata Expense
    const itemDesc =
      validItems
        .map((i) => `${i.quantity} ${i.unit || "unit"} ${i.name.trim()}`)
        .join(", ") || "Bakery expense slip";
    const paymentMode: KhataPaymentMode = input.paymentMode ?? "Cash";
    const khataEntry: KhataEntry = {
      txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction: "out",
      category: "expense_slip",
      party_name: partyName,
      description: `Scanned expense (${billDateIso}): ${itemDesc}`,
      amount_inr: finalTotalInr,
      payment_mode: paymentMode,
      status: "committed",
      created_at: nowIso,
    };
    const undoRecord: UndoRecord = {
      undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "scanned_expense_slip",
      summary: `Reversed expense slip for ${partyName} (₹${finalTotalInr.toLocaleString("en-IN")})`,
      txn_id: khataEntry.txn_id,
      amount_inr: finalTotalInr,
    };

    if (fsDb) {
      await fsDb.runTransaction(async (tx) => {
        const undoRef = fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID);
        const undoSnap = await tx.get(undoRef);
        const existingUndo =
          (undoSnap.data() as { records?: UndoRecord[] } | undefined)
            ?.records ?? [];
        tx.set(
          fsDb.collection(COLLECTIONS.khata_entries).doc(khataEntry.txn_id),
          { ...khataEntry }
        );
        tx.set(undoRef, { records: [...existingUndo, undoRecord] });
      });
      const state = await readFirestoreDatabase(fsDb, false);
      return {
        documentType: input.documentType,
        partyOrBillerName: partyName,
        totalAmountInr: finalTotalInr,
        khataEntry,
        state,
      };
    }

    const db = await ensureLocalDatabaseFile();
    db.undo_stack = db.undo_stack ?? [];
    db.khata_entries.push(khataEntry);
    db.undo_stack.push(undoRecord);
    await writeLocalDatabase(db);
    return {
      documentType: input.documentType,
      partyOrBillerName: partyName,
      totalAmountInr: finalTotalInr,
      khataEntry,
      state: db,
    };
  });
}

// ============================================================================
// One-Tap WhatsApp Khata Nudges
// ============================================================================

export interface PrepareWhatsAppNudgeInput {
  partyName: string;
  language?: NudgeLanguage;
}

export async function prepareWhatsAppNudge(input: PrepareWhatsAppNudgeInput) {
  const db = await getBakeryState();
  const query = input.partyName?.trim() ?? "";
  if (!query) {
    throw new Error("Retailer partyName is required to prepare a WhatsApp nudge.");
  }

  const retailer = findByName(db.retailers, query);
  if (!retailer) {
    const available = db.retailers.map((r) => r.name).join(", ");
    throw new Error(
      `Retailer "${query}" not found in Khata. Available retailers: ${available}.`
    );
  }

  const language: NudgeLanguage =
    input.language === "kn" || input.language === "hi" || input.language === "en"
      ? input.language
      : retailer.preferredLanguage ?? "kn";

  // Find latest credit sale or Khata context for this retailer
  const latestSale = [...db.khata_entries]
    .filter(
      (e) =>
        e.status === "committed" &&
        e.category === "retailer_credit_sale" &&
        normalizeText(e.party_name) === normalizeText(retailer.name)
    )
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )[0];

  const recentItemsSummary = latestSale?.description ?? "";
  const countdown = computeCreditCountdown({
    balanceInr: retailer.current_balance_inr,
    creditPeriodDays: retailer.creditPeriodDays ?? retailer.credit_cycle_days,
    creditStartDate: retailer.creditStartDate,
    fallbackStartDate: retailer.oldest_unpaid_date,
    partyType: "retailer",
  });
  const bakeryUpiId = db.bakeryUpiId?.trim() || DEFAULT_BAKERY_UPI_ID;

  const built = buildWhatsAppKhataNudge({
    retailerName: retailer.name,
    balanceInr: retailer.current_balance_inr,
    recentItemsSummary,
    language,
    phone: retailer.phone,
    bakeryUpiId,
    creditPeriodDays: countdown.creditPeriodDays,
    daysElapsed: countdown.daysElapsed,
    daysRemaining: countdown.daysRemaining,
  });

  return {
    buyerId: retailer.buyer_id,
    retailerName: retailer.name,
    balanceInr: retailer.current_balance_inr,
    phone: retailer.phone ?? "",
    recentItemsSummary,
    creditPeriodDays: countdown.creditPeriodDays,
    daysElapsed: countdown.daysElapsed,
    daysRemaining: countdown.daysRemaining,
    bakeryUpiId,
    language: built.language,
    message: built.message,
    whatsappUrl: built.whatsappUrl,
    upiPaymentLink: built.upiPaymentLink,
    normalizedPhoneDigits: built.normalizedPhoneDigits,
    state: db,
  };
}

export interface UpdateRetailerContactInput {
  buyerId?: string;
  partyName?: string;
  phone?: string;
  preferredLanguage?: NudgeLanguage;
}

export async function updateRetailerContact(
  input: UpdateRetailerContactInput
) {
  return withLock(async () => {
    const cleanPhone = input.phone?.trim() ?? "";
    const fsDb = getFirestoreClient();

    if (fsDb) {
      const current = await readFirestoreDatabase(fsDb, true);
      const retailer =
        (input.buyerId
          ? current.retailers.find((r) => r.buyer_id === input.buyerId)
          : undefined) ??
        (input.partyName
          ? findByName(current.retailers, input.partyName)
          : undefined);

      if (!retailer) {
        throw new Error("Target retailer not found.");
      }

      const patch: Partial<Retailer> = {
        phone: cleanPhone,
        ...(input.preferredLanguage
          ? { preferredLanguage: input.preferredLanguage }
          : {}),
      };

      await fsDb
        .collection(COLLECTIONS.retailers)
        .doc(retailer.buyer_id)
        .update(patch);

      const state = await readFirestoreDatabase(fsDb, false);
      const updated =
        state.retailers.find((r) => r.buyer_id === retailer.buyer_id) ?? {
          ...retailer,
          ...patch,
        };
      return { retailer: updated, state };
    }

    const db = await ensureLocalDatabaseFile();
    const retailer =
      (input.buyerId
        ? db.retailers.find((r) => r.buyer_id === input.buyerId)
        : undefined) ??
      (input.partyName ? findByName(db.retailers, input.partyName) : undefined);

    if (!retailer) {
      throw new Error("Target retailer not found.");
    }

    retailer.phone = cleanPhone;
    if (input.preferredLanguage) {
      retailer.preferredLanguage = input.preferredLanguage;
    }

    await writeLocalDatabase(db);
    return { retailer, state: db };
  });
}

// ============================================================================
// Owner Daily Profit & Cashflow Pulse
// ============================================================================

export async function getDailyProfitAndCashflowPulse() {
  const state = await getBakeryState();
  const pulse = computeDailyProfitAndCashflowPulse(state);
  return {
    ...pulse,
    state,
  };
}

// ============================================================================
// One-Click GST & Accountant CSV Summary
// ============================================================================

export async function getGstAndAccountantSummary() {
  const state = await getBakeryState();
  const summary = computeGstAndAccountantSummary(state);
  return {
    ...summary,
    state,
  };
}

// ============================================================================
// Two-Sided 15-Day Credit Reminders & UPI Settings
// ============================================================================

export async function getCreditReminders() {
  const state = await getBakeryState();
  const reminders = computeAllCreditReminders(state);
  return {
    ...reminders,
    state,
  };
}

export async function updateBakeryUpiId(bakeryUpiId: string) {
  return withLock(async () => {
    const cleanUpiId = bakeryUpiId.trim();
    const fsDb = getFirestoreClient();

    if (fsDb) {
      await fsDb
        .collection(COLLECTIONS.meta)
        .doc(SETTINGS_META_DOC_ID)
        .set({ bakeryUpiId: cleanUpiId }, { merge: true });
      const state = await readFirestoreDatabase(fsDb, false);
      return {
        bakeryUpiId: state.bakeryUpiId ?? cleanUpiId,
        state,
      };
    }

    const db = await ensureLocalDatabaseFile();
    db.bakeryUpiId = cleanUpiId;
    await writeLocalDatabase(db);
    return {
      bakeryUpiId: cleanUpiId,
      state: db,
    };
  });
}

// ============================================================================
// Recipe / BOM Auto-Deduction on Production Batches
// ============================================================================

export interface LogProductionBatchInput {
  itemName: string;
  quantityProduced: number;
  notes?: string;
}

export async function logProductionBatch(input: LogProductionBatchInput) {
  return withLock(async () => {
    const rawItemName = input.itemName?.trim();
    if (!rawItemName) {
      throw new Error("Baked product name is required.");
    }
    const qty = Number(input.quantityProduced);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error("Quantity produced must be greater than zero.");
    }

    const cleanNotes = input.notes?.trim() ?? "";
    const nowIso = new Date().toISOString();
    const fsDb = getFirestoreClient();

    if (fsDb) {
      let targetBaked!: BakedProductItem;
      let bakedCreatedNew = false;
      let bomResult!: BatchIngredientsResult;

      await fsDb.runTransaction(async (tx) => {
        const [rawSnap, bakedSnap, undoSnap] = await Promise.all([
          tx.get(fsDb.collection(COLLECTIONS.raw_materials)),
          tx.get(fsDb.collection(COLLECTIONS.baked_products)),
          tx.get(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID)),
        ]);

        const rawList = rawSnap.docs.map((d) => d.data() as RawMaterialItem);
        const bakedList = bakedSnap.docs.map((d) => d.data() as BakedProductItem);
        const existingUndo =
          (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ??
          [];

        const matchedBaked = findByName(bakedList, rawItemName);
        const recipe = findBakeryRecipe(matchedBaked?.name ?? rawItemName);
        const resolvedName =
          matchedBaked?.name ?? recipe?.productName ?? rawItemName;

        bomResult = calculateBatchIngredients(resolvedName, qty, rawList);

        const prevBatches = matchedBaked ? cloneBatches(matchedBaked.batches) ?? [] : undefined;
        const prevLastBakedAt = matchedBaked?.lastBakedAt ?? "";
        const prevExpired = matchedBaked?.expired;
        const prevStatus = matchedBaked?.status;
        const prevExpiryDate = matchedBaked?.expiryDate;

        if (matchedBaked) {
          targetBaked = appendFreshBatchToItem(matchedBaked, qty, nowIso);
          tx.update(
            fsDb
              .collection(COLLECTIONS.baked_products)
              .doc(matchedBaked.item_id),
            buildBakedStockUpdatePayload(targetBaked)
          );
        } else {
          bakedCreatedNew = true;
          const slug = normalizeText(resolvedName)
            .replace(/\s+/g, "_")
            .slice(0, 24);
          const itemId = `baked_${slug || "item"}_${Date.now().toString(36)}`;
          const shelfLife = getDefaultShelfLifeHours(resolvedName);
          const expiresAtIso = new Date(
            new Date(nowIso).getTime() + shelfLife * 3600000
          ).toISOString();
          targetBaked = {
            item_id: itemId,
            name: resolvedName,
            unit: recipe?.unit ?? "pcs",
            qty_in_stock: roundQty3(qty),
            selling_price_inr: recipe?.defaultSellingPriceInr ?? 20,
            batch_trigger_threshold: 20,
            shelfLifeHours: shelfLife,
            lastBakedAt: nowIso,
            expiryDate: getIstDateKey(expiresAtIso),
            status: "fresh",
            expired: false,
            batches: [
              {
                batchId: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                quantity: roundQty3(qty),
                bakedAt: nowIso,
                expiresAt: expiresAtIso,
                expiryDate: getIstDateKey(expiresAtIso),
                shelfLifeHours: shelfLife,
                status: "fresh",
                expired: false,
              },
            ],
          };
          tx.set(
            fsDb.collection(COLLECTIONS.baked_products).doc(itemId),
            { ...targetBaked }
          );
        }

        const movementIds: string[] = [];
        const rawDeltas: ProductionRawDelta[] = [];

        const batchMovement = createStockMovementRecord({
          id: `mov_${Date.now()}_batch_${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowIso,
          category: "baked_product",
          direction: "IN",
          channel: "Production Batch",
          partyName: cleanNotes
            ? `Bakery Kitchen (${cleanNotes})`
            : "Bakery Kitchen",
          itemName: targetBaked.name,
          quantity: qty,
          unit: targetBaked.unit,
          amountInr: Math.round(targetBaked.selling_price_inr * qty),
        });
        movementIds.push(batchMovement.id);
        tx.set(
          fsDb.collection(COLLECTIONS.stock_movements).doc(batchMovement.id),
          { ...batchMovement }
        );

        for (let idx = 0; idx < bomResult.deductedLines.length; idx += 1) {
          const line = bomResult.deductedLines[idx];
          if (!line.matchedRawItemId || line.deductedStockQty <= 0) continue;
          const rawItem = rawList.find(
            (r) => r.item_id === line.matchedRawItemId
          );
          if (!rawItem) continue;

          const actualDeducted = Math.min(
            Math.max(0, roundQty3(rawItem.qty_in_stock)),
            line.deductedStockQty
          );
          if (actualDeducted <= 0) continue;

          const nextRawQty = Math.max(
            0,
            roundQty3(rawItem.qty_in_stock - actualDeducted)
          );
          tx.update(
            fsDb.collection(COLLECTIONS.raw_materials).doc(rawItem.item_id),
            { qty_in_stock: nextRawQty }
          );
          rawDeltas.push({
            item_id: rawItem.item_id,
            qty_deducted: actualDeducted,
          });

          const rawMov = createStockMovementRecord({
            id: `mov_${Date.now()}_raw_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowIso,
            category: "raw_material",
            direction: "OUT",
            channel: "Production Batch Consumption",
            partyName: cleanNotes
              ? `Batch: ${targetBaked.name} (${cleanNotes})`
              : `Batch: ${targetBaked.name} x${qty}`,
            itemName: rawItem.name,
            quantity: actualDeducted,
            unit: rawItem.unit,
            amountInr: Math.round(line.estimatedCostInr),
          });
          movementIds.push(rawMov.id);
          tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(rawMov.id), {
            ...rawMov,
          });
        }

        const undoRecord: UndoRecord = {
          undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: "production_batch",
          summary: `Reversed batch +${qty} ${targetBaked.unit} ${targetBaked.name} & restored ${rawDeltas.length} raw material(s)`,
          item_id: targetBaked.item_id,
          qty,
          amount_inr: Math.round(bomResult.totalEstimatedCostInr),
          baked_item_created_new: bakedCreatedNew,
          ...(prevBatches !== undefined ? { prev_batches: prevBatches } : {}),
          ...(matchedBaked ? { prev_last_baked_at: prevLastBakedAt } : {}),
          ...(prevExpired !== undefined ? { prev_expired: prevExpired } : {}),
          ...(prevStatus !== undefined ? { prev_status: prevStatus } : {}),
          ...(prevExpiryDate !== undefined ? { prev_expiry_date: prevExpiryDate } : {}),
          production_raw_deltas: rawDeltas,
          movement_ids: movementIds,
        };
        tx.set(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID), {
          records: [...existingUndo, undoRecord],
        });
      });

      const state = await readFirestoreDatabase(fsDb, false);
      return {
        itemName: targetBaked.name,
        quantityProduced: qty,
        unit: targetBaked.unit,
        newBakedQtyInStock: targetBaked.qty_in_stock,
        bakedItemCreatedNew: bakedCreatedNew,
        deductedIngredients: bomResult.deductedLines,
        allIngredients: bomResult.ingredients,
        warnings: bomResult.warnings,
        totalEstimatedCostInr: bomResult.totalEstimatedCostInr,
        estimatedUnitCostInr: bomResult.estimatedUnitCostInr,
        recipeFound: bomResult.recipeFound,
        notes: cleanNotes,
        state,
      };
    }

    // Local JSON fallback
    const db = await ensureLocalDatabaseFile();
    db.undo_stack = db.undo_stack ?? [];
    db.stock_movements = db.stock_movements ?? [];

    let targetBaked = findByName(db.baked_products, rawItemName);
    const recipe = findBakeryRecipe(targetBaked?.name ?? rawItemName);
    const resolvedName = targetBaked?.name ?? recipe?.productName ?? rawItemName;
    const bomResult = calculateBatchIngredients(
      resolvedName,
      qty,
      db.raw_materials
    );

    let bakedCreatedNew = false;
    const prevBatches = targetBaked ? cloneBatches(targetBaked.batches) ?? [] : undefined;
    const prevLastBakedAt = targetBaked?.lastBakedAt ?? "";
    const prevExpired = targetBaked?.expired;
    const prevStatus = targetBaked?.status;
    const prevExpiryDate = targetBaked?.expiryDate;
    const hadTargetBaked = Boolean(targetBaked);

    if (targetBaked) {
      Object.assign(targetBaked, appendFreshBatchToItem(targetBaked, qty, nowIso));
    } else {
      bakedCreatedNew = true;
      const slug = normalizeText(resolvedName)
        .replace(/\s+/g, "_")
        .slice(0, 24);
      const shelfLife = getDefaultShelfLifeHours(resolvedName);
      const expiresAtIso = new Date(
        new Date(nowIso).getTime() + shelfLife * 3600000
      ).toISOString();
      targetBaked = {
        item_id: `baked_${slug || "item"}_${Date.now().toString(36)}`,
        name: resolvedName,
        unit: recipe?.unit ?? "pcs",
        qty_in_stock: roundQty3(qty),
        selling_price_inr: recipe?.defaultSellingPriceInr ?? 20,
        batch_trigger_threshold: 20,
        shelfLifeHours: shelfLife,
        lastBakedAt: nowIso,
        expiryDate: getIstDateKey(expiresAtIso),
        status: "fresh",
        expired: false,
        batches: [
          {
            batchId: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            quantity: roundQty3(qty),
            bakedAt: nowIso,
            expiresAt: expiresAtIso,
            expiryDate: getIstDateKey(expiresAtIso),
            shelfLifeHours: shelfLife,
            status: "fresh",
            expired: false,
          },
        ],
      };
      db.baked_products.push(targetBaked);
    }

    const movementIds: string[] = [];
    const rawDeltas: ProductionRawDelta[] = [];

    const batchMovement = createStockMovementRecord({
      id: `mov_${Date.now()}_batch_${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowIso,
      category: "baked_product",
      direction: "IN",
      channel: "Production Batch",
      partyName: cleanNotes
        ? `Bakery Kitchen (${cleanNotes})`
        : "Bakery Kitchen",
      itemName: targetBaked.name,
      quantity: qty,
      unit: targetBaked.unit,
      amountInr: Math.round(targetBaked.selling_price_inr * qty),
    });
    movementIds.push(batchMovement.id);
    db.stock_movements.unshift(batchMovement);

    for (let idx = 0; idx < bomResult.deductedLines.length; idx += 1) {
      const line = bomResult.deductedLines[idx];
      if (!line.matchedRawItemId || line.deductedStockQty <= 0) continue;
      const rawItem = db.raw_materials.find(
        (r) => r.item_id === line.matchedRawItemId
      );
      if (!rawItem) continue;

      const actualDeducted = Math.min(
        Math.max(0, roundQty3(rawItem.qty_in_stock)),
        line.deductedStockQty
      );
      if (actualDeducted <= 0) continue;

      rawItem.qty_in_stock = Math.max(
        0,
        roundQty3(rawItem.qty_in_stock - actualDeducted)
      );
      rawDeltas.push({
        item_id: rawItem.item_id,
        qty_deducted: actualDeducted,
      });

      const rawMov = createStockMovementRecord({
        id: `mov_${Date.now()}_raw_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: nowIso,
        category: "raw_material",
        direction: "OUT",
        channel: "Production Batch Consumption",
        partyName: cleanNotes
          ? `Batch: ${targetBaked.name} (${cleanNotes})`
          : `Batch: ${targetBaked.name} x${qty}`,
        itemName: rawItem.name,
        quantity: actualDeducted,
        unit: rawItem.unit,
        amountInr: Math.round(line.estimatedCostInr),
      });
      movementIds.push(rawMov.id);
      db.stock_movements.unshift(rawMov);
    }

    db.undo_stack.push({
      undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "production_batch",
      summary: `Reversed batch +${qty} ${targetBaked.unit} ${targetBaked.name} & restored ${rawDeltas.length} raw material(s)`,
      item_id: targetBaked.item_id,
      qty,
      amount_inr: Math.round(bomResult.totalEstimatedCostInr),
      baked_item_created_new: bakedCreatedNew,
      ...(prevBatches !== undefined ? { prev_batches: prevBatches } : {}),
      ...(hadTargetBaked ? { prev_last_baked_at: prevLastBakedAt } : {}),
      ...(prevExpired !== undefined ? { prev_expired: prevExpired } : {}),
      ...(prevStatus !== undefined ? { prev_status: prevStatus } : {}),
      ...(prevExpiryDate !== undefined ? { prev_expiry_date: prevExpiryDate } : {}),
      production_raw_deltas: rawDeltas,
      movement_ids: movementIds,
    });

    await writeLocalDatabase(db);
    return {
      itemName: targetBaked.name,
      quantityProduced: qty,
      unit: targetBaked.unit,
      newBakedQtyInStock: targetBaked.qty_in_stock,
      bakedItemCreatedNew: bakedCreatedNew,
      deductedIngredients: bomResult.deductedLines,
      allIngredients: bomResult.ingredients,
      warnings: bomResult.warnings,
      totalEstimatedCostInr: bomResult.totalEstimatedCostInr,
      estimatedUnitCostInr: bomResult.estimatedUnitCostInr,
      recipeFound: bomResult.recipeFound,
      notes: cleanNotes,
      state: db,
    };
  });
}

// ============================================================================
// Batch Expiry & Day-End Unsold Stock / Wastage Closeout
// ============================================================================

export interface RecordDayEndCloseoutInput {
  itemName: string;
  quantity: number;
  disposition: WastageDisposition;
  discountedUnitPrice?: number;
  notes?: string;
}

export async function recordDayEndCloseout(input: RecordDayEndCloseoutInput) {
  return withLock(async () => {
    const rawItemName = input.itemName?.trim();
    if (!rawItemName) {
      throw new Error("Baked product name is required.");
    }
    const qty = Number(input.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error("Unsold quantity must be greater than zero.");
    }
    const disposition: WastageDisposition =
      input.disposition === "clearance_discount"
        ? "clearance_discount"
        : "wastage_spoiled";

    const cleanNotes = input.notes?.trim() ?? "";
    const nowIso = new Date().toISOString();
    const dateIst = getIstDateKey(nowIso);
    const fsDb = getFirestoreClient();

    if (fsDb) {
      let wastageEntry!: WastageEntry;
      let khataEntry: KhataEntry | null = null;
      let newQtyInStock = 0;
      let resolvedName = rawItemName;
      let resolvedUnit = "pcs";
      let actualDeducted = 0;

      await fsDb.runTransaction(async (tx) => {
        const [rawSnap, bakedSnap, undoSnap] = await Promise.all([
          tx.get(fsDb.collection(COLLECTIONS.raw_materials)),
          tx.get(fsDb.collection(COLLECTIONS.baked_products)),
          tx.get(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID)),
        ]);

        const rawList = rawSnap.docs.map((d) => d.data() as RawMaterialItem);
        const bakedList = bakedSnap.docs.map((d) => d.data() as BakedProductItem);
        const existingUndo =
          (undoSnap.data() as { records?: UndoRecord[] } | undefined)?.records ??
          [];

        const matchedBaked = findByName(bakedList, rawItemName);
        if (!matchedBaked) {
          throw new Error(`Baked product "${rawItemName}" not found.`);
        }

        resolvedName = matchedBaked.name;
        resolvedUnit = matchedBaked.unit;
        const txNowMs = Date.now();
        actualDeducted = Math.min(
          Math.max(0, roundQty3(matchedBaked.qty_in_stock)),
          qty
        );
        const updatedCloseoutItem = deductCloseoutStockFromItem(
          matchedBaked,
          actualDeducted,
          txNowMs
        );
        newQtyInStock = updatedCloseoutItem.qty_in_stock;

        const defaultClearanceUnitPrice = Math.max(
          1,
          Math.round(matchedBaked.selling_price_inr * 0.5)
        );
        const clearanceUnitPrice =
          disposition === "clearance_discount"
            ? Number.isFinite(input.discountedUnitPrice) &&
              Number(input.discountedUnitPrice) > 0
              ? Number(input.discountedUnitPrice)
              : defaultClearanceUnitPrice
            : 0;
        const recoveredAmountInr =
          disposition === "clearance_discount"
            ? Math.max(0, Math.round(clearanceUnitPrice * qty))
            : 0;

        const bomEstimate = estimateBatchUnitCost(resolvedName, 100, rawList);
        const unitCostInr =
          bomEstimate.recipeFound && bomEstimate.costPerUnitInr > 0
            ? bomEstimate.costPerUnitInr
            : matchedBaked.selling_price_inr * 0.55;
        const grossCostInr = Math.max(1, Math.round(unitCostInr * qty));
        const estimatedCostLossInr =
          disposition === "wastage_spoiled"
            ? grossCostInr
            : Math.max(0, grossCostInr - recoveredAmountInr);

        wastageEntry = {
          id: `was_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dateIst,
          timestamp: nowIso,
          itemName: resolvedName,
          quantity: qty,
          unit: resolvedUnit,
          disposition,
          recoveredAmountInr,
          estimatedCostLossInr,
          notes:
            cleanNotes ||
            (disposition === "wastage_spoiled"
              ? "Day-end unsold spoilage write-off"
              : `Day-end clearance discount @ ₹${clearanceUnitPrice}/${resolvedUnit}`),
        };

        const movement = createStockMovementRecord({
          id: `mov_${Date.now()}_close_${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowIso,
          category: "baked_product",
          direction: "OUT",
          channel:
            disposition === "wastage_spoiled"
              ? "Day-End Wastage"
              : "Day-End Clearance Sale",
          partyName:
            disposition === "wastage_spoiled"
              ? "Spoilage / Wastage"
              : "Clearance Counter",
          itemName: resolvedName,
          quantity: actualDeducted > 0 ? actualDeducted : qty,
          unit: resolvedUnit,
          amountInr:
            disposition === "wastage_spoiled"
              ? estimatedCostLossInr
              : recoveredAmountInr,
        });

        tx.update(
          fsDb.collection(COLLECTIONS.baked_products).doc(matchedBaked.item_id),
          buildBakedStockUpdatePayload(updatedCloseoutItem)
        );
        tx.set(
          fsDb.collection(COLLECTIONS.wastage_entries).doc(wastageEntry.id),
          { ...wastageEntry }
        );
        tx.set(fsDb.collection(COLLECTIONS.stock_movements).doc(movement.id), {
          ...movement,
        });

        if (disposition === "clearance_discount" && recoveredAmountInr > 0) {
          khataEntry = {
            txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            direction: "in",
            category: "counter_collection",
            party_name: "Clearance Counter",
            description: `Day-end clearance: ${qty} ${resolvedUnit} ${resolvedName} @ ₹${clearanceUnitPrice}`,
            amount_inr: recoveredAmountInr,
            payment_mode: "Cash",
            status: "committed",
            created_at: nowIso,
          };
          tx.set(
            fsDb.collection(COLLECTIONS.khata_entries).doc(khataEntry.txn_id),
            { ...khataEntry }
          );
        }

        const undoRecord: UndoRecord = {
          undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: "day_end_closeout",
          summary: `Reversed ${qty} ${resolvedUnit} ${resolvedName} ${
            disposition === "wastage_spoiled" ? "wastage" : "clearance"
          } closeout`,
          item_id: matchedBaked.item_id,
          qty: actualDeducted,
          wastage_id: wastageEntry.id,
          txn_id: khataEntry?.txn_id,
          amount_inr:
            disposition === "clearance_discount"
              ? recoveredAmountInr
              : estimatedCostLossInr,
          ...(matchedBaked.batches ? { prev_batches: cloneBatches(matchedBaked.batches) } : {}),
          ...(matchedBaked.lastBakedAt !== undefined
            ? { prev_last_baked_at: matchedBaked.lastBakedAt }
            : {}),
          ...(matchedBaked.expired !== undefined ? { prev_expired: matchedBaked.expired } : {}),
          ...(matchedBaked.status !== undefined ? { prev_status: matchedBaked.status } : {}),
          ...(matchedBaked.expiryDate !== undefined
            ? { prev_expiry_date: matchedBaked.expiryDate }
            : {}),
          movement_ids: [movement.id],
        };
        tx.set(fsDb.collection(COLLECTIONS.meta).doc(UNDO_META_DOC_ID), {
          records: [...existingUndo, undoRecord],
        });
      });

      const state = await readFirestoreDatabase(fsDb, false);
      return {
        wastageEntry,
        khataEntry,
        newQtyInStock,
        state,
      };
    }

    // Local JSON fallback
    const db = await ensureLocalDatabaseFile();
    db.undo_stack = db.undo_stack ?? [];
    db.stock_movements = db.stock_movements ?? [];
    db.wastage_entries = db.wastage_entries ?? [];

    const matchedBaked = findByName(db.baked_products, rawItemName);
    if (!matchedBaked) {
      throw new Error(`Baked product "${rawItemName}" not found.`);
    }

    const closeoutNowMs = Date.now();
    const prevBatches = cloneBatches(matchedBaked.batches);
    const prevLastBakedAt = matchedBaked.lastBakedAt;
    const prevExpired = matchedBaked.expired;
    const prevStatus = matchedBaked.status;
    const prevExpiryDate = matchedBaked.expiryDate;

    const actualDeducted = Math.min(
      Math.max(0, roundQty3(matchedBaked.qty_in_stock)),
      qty
    );
    Object.assign(
      matchedBaked,
      deductCloseoutStockFromItem(matchedBaked, actualDeducted, closeoutNowMs)
    );

    const defaultClearanceUnitPrice = Math.max(
      1,
      Math.round(matchedBaked.selling_price_inr * 0.5)
    );
    const clearanceUnitPrice =
      disposition === "clearance_discount"
        ? Number.isFinite(input.discountedUnitPrice) &&
          Number(input.discountedUnitPrice) > 0
          ? Number(input.discountedUnitPrice)
          : defaultClearanceUnitPrice
        : 0;
    const recoveredAmountInr =
      disposition === "clearance_discount"
        ? Math.max(0, Math.round(clearanceUnitPrice * qty))
        : 0;

    const bomEstimate = estimateBatchUnitCost(
      matchedBaked.name,
      100,
      db.raw_materials
    );
    const unitCostInr =
      bomEstimate.recipeFound && bomEstimate.costPerUnitInr > 0
        ? bomEstimate.costPerUnitInr
        : matchedBaked.selling_price_inr * 0.55;
    const grossCostInr = Math.max(1, Math.round(unitCostInr * qty));
    const estimatedCostLossInr =
      disposition === "wastage_spoiled"
        ? grossCostInr
        : Math.max(0, grossCostInr - recoveredAmountInr);

    const wastageEntry: WastageEntry = {
      id: `was_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateIst,
      timestamp: nowIso,
      itemName: matchedBaked.name,
      quantity: qty,
      unit: matchedBaked.unit,
      disposition,
      recoveredAmountInr,
      estimatedCostLossInr,
      notes:
        cleanNotes ||
        (disposition === "wastage_spoiled"
          ? "Day-end unsold spoilage write-off"
          : `Day-end clearance discount @ ₹${clearanceUnitPrice}/${matchedBaked.unit}`),
    };
    db.wastage_entries.unshift(wastageEntry);

    const movement = createStockMovementRecord({
      id: `mov_${Date.now()}_close_${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowIso,
      category: "baked_product",
      direction: "OUT",
      channel:
        disposition === "wastage_spoiled"
          ? "Day-End Wastage"
          : "Day-End Clearance Sale",
      partyName:
        disposition === "wastage_spoiled"
          ? "Spoilage / Wastage"
          : "Clearance Counter",
      itemName: matchedBaked.name,
      quantity: actualDeducted > 0 ? actualDeducted : qty,
      unit: matchedBaked.unit,
      amountInr:
        disposition === "wastage_spoiled"
          ? estimatedCostLossInr
          : recoveredAmountInr,
    });
    db.stock_movements.unshift(movement);

    let khataEntry: KhataEntry | null = null;
    if (disposition === "clearance_discount" && recoveredAmountInr > 0) {
      khataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "in",
        category: "counter_collection",
        party_name: "Clearance Counter",
        description: `Day-end clearance: ${qty} ${matchedBaked.unit} ${matchedBaked.name} @ ₹${clearanceUnitPrice}`,
        amount_inr: recoveredAmountInr,
        payment_mode: "Cash",
        status: "committed",
        created_at: nowIso,
      };
      db.khata_entries.push(khataEntry);
    }

    db.undo_stack.push({
      undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "day_end_closeout",
      summary: `Reversed ${qty} ${matchedBaked.unit} ${matchedBaked.name} ${
        disposition === "wastage_spoiled" ? "wastage" : "clearance"
      } closeout`,
      item_id: matchedBaked.item_id,
      qty: actualDeducted,
      wastage_id: wastageEntry.id,
      txn_id: khataEntry?.txn_id,
      amount_inr:
        disposition === "clearance_discount"
          ? recoveredAmountInr
          : estimatedCostLossInr,
      ...(prevBatches ? { prev_batches: prevBatches } : {}),
      ...(prevLastBakedAt !== undefined ? { prev_last_baked_at: prevLastBakedAt } : {}),
      ...(prevExpired !== undefined ? { prev_expired: prevExpired } : {}),
      ...(prevStatus !== undefined ? { prev_status: prevStatus } : {}),
      ...(prevExpiryDate !== undefined ? { prev_expiry_date: prevExpiryDate } : {}),
      movement_ids: [movement.id],
    });

    await writeLocalDatabase(db);
    return {
      wastageEntry,
      khataEntry,
      newQtyInStock: matchedBaked.qty_in_stock,
      state: db,
    };
  });
}

// ============================================================================
// One-Tap Printable & WhatsApp Digital Delivery Challan / GST Invoice
// ============================================================================

export interface GenerateDeliveryChallanInput {
  partyName: string;
  challanNumber?: string;
  items?: Array<{
    itemName: string;
    quantity: number;
    unit?: string;
    unitRateInr?: number;
  }>;
}

export async function generateDeliveryChallan(
  input: GenerateDeliveryChallanInput
) {
  const state = await getBakeryState();
  const query = input.partyName?.trim() ?? "";
  if (!query) {
    throw new Error("Party or retailer name is required to generate a challan.");
  }

  const retailer = findByName(state.retailers, query);
  const resolvedName = retailer?.name ?? query;
  const extracted = extractChallanItemsForParty(state, resolvedName);

  const hasExplicitItems = Array.isArray(input.items) && input.items.length > 0;
  const resolvedItems: DeliveryChallanLineInput[] = hasExplicitItems
    ? input.items!
        .filter((i) => i.itemName?.trim() && Number(i.quantity) > 0)
        .map((line) => {
          const matchedBaked = findByName(state.baked_products, line.itemName);
          return {
            itemName: matchedBaked?.name ?? line.itemName.trim(),
            quantity: Number(line.quantity),
            unit: line.unit?.trim() || matchedBaked?.unit || "pcs",
            unitRateInr:
              line.unitRateInr && line.unitRateInr > 0
                ? line.unitRateInr
                : matchedBaked?.selling_price_inr ?? 15,
          };
        })
    : extracted.items;

  const strictStockCheck =
    hasExplicitItems || extracted.source !== "committed_sale";
  const stockCheck = validateDeliveryChallanItems(
    resolvedItems,
    state.baked_products,
    { strictStockCheck }
  );

  if (!stockCheck.valid) {
    throw new Error(
      stockCheck.blockingReason ||
        "Blocked: Cannot create Delivery Challan / Invoice from expired stock."
    );
  }

  const challan = buildDeliveryChallanData({
    partyName: resolvedName,
    phone: retailer?.phone ?? "",
    items: resolvedItems,
    dateIst: hasExplicitItems ? getIstDateKey(new Date()) : extracted.dateIst,
    challanNumber: input.challanNumber,
    bakeryUpiId: state.bakeryUpiId ?? DEFAULT_BAKERY_UPI_ID,
    paymentStatus: hasExplicitItems ? "15-Day Credit" : extracted.paymentStatus,
  });

  return {
    partyName: resolvedName,
    phone: retailer?.phone ?? "",
    challan,
    state,
  };
}
