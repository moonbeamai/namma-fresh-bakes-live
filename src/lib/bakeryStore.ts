import { promises as fs } from "fs";
import path from "path";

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
}

export interface Supplier {
  supplier_id: string;
  name: string;
  items_supplied: string;
  phone: string;
  pending_payable_inr: number;
}

export interface Retailer {
  buyer_id: string;
  name: string;
  credit_limit_inr: number;
  credit_cycle_days: number;
  current_balance_inr: number;
  oldest_unpaid_date: string;
}

export type KhataDirection = "in" | "out";
export type KhataCategory =
  | "retailer_payment"
  | "counter_collection"
  | "supplier_payment"
  | "retailer_credit_sale"
  | "utility_payment";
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

export interface UndoRecord {
  undo_id: string;
  kind:
    | "retailer_credit_sale"
    | "supplier_stock_in"
    | "baked_batch_in"
    | "supplier_payment"
    | "b2b_payment"
    | "counter_collection"
    | "utility_payment";
  summary: string;
  txn_id?: string;
  item_id?: string;
  qty?: number;
  buyer_id?: string;
  supplier_id?: string;
  bill_id?: string;
  amount_inr?: number;
  prev_oldest_unpaid_date?: string;
  prev_bill_status?: UtilityBillStatus;
}

export interface BakeryDatabase {
  raw_materials: RawMaterialItem[];
  baked_products: BakedProductItem[];
  suppliers: Supplier[];
  retailers: Retailer[];
  khata_entries: KhataEntry[];
  approval_queue: ApprovalRequest[];
  utility_bills: UtilityBill[];
  undo_stack?: UndoRecord[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "bakery-db.json");

// Simple in-process mutex so concurrent API writes never clobber bakery-db.json
let writeQueue: Promise<void> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function daysFromToday(offsetDays: number): string {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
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
      },
      {
        item_id: "baked_paneer_puff",
        name: "Paneer Puff",
        unit: "pcs",
        qty_in_stock: 80,
        selling_price_inr: 25,
        batch_trigger_threshold: 20,
      },
      {
        item_id: "baked_dilpasand",
        name: "Dilpasand",
        unit: "pcs",
        qty_in_stock: 45,
        selling_price_inr: 60,
        batch_trigger_threshold: 15,
      },
    ],
    suppliers: [
      {
        supplier_id: "sup_lakshmi",
        name: "Sri Lakshmi Traders",
        items_supplied: "Maida & Sugar",
        phone: "+91 98450 11223",
        pending_payable_inr: 18500,
      },
      {
        supplier_id: "sup_nandini",
        name: "KMF Nandini Depot",
        items_supplied: "Ghee & Butter",
        phone: "+91 98450 22334",
        pending_payable_inr: 9200,
      },
      {
        supplier_id: "sup_metro",
        name: "Metro Cash & Carry",
        items_supplied: "Oil & Packaging",
        phone: "+91 98450 33445",
        pending_payable_inr: 4200,
      },
    ],
    retailers: [
      {
        buyer_id: "buy_ramesh_cafe",
        name: "Ramesh Cafe",
        credit_limit_inr: 10000,
        credit_cycle_days: 15,
        current_balance_inr: 4200,
        oldest_unpaid_date: daysFromToday(-18),
      },
      {
        buyer_id: "buy_ganesh_tea",
        name: "Ganesh Tea Stall",
        credit_limit_inr: 5000,
        credit_cycle_days: 15,
        current_balance_inr: 1200,
        oldest_unpaid_date: daysFromToday(-5),
      },
      {
        buyer_id: "buy_sri_sai",
        name: "Sri Sai Caterers",
        credit_limit_inr: 15000,
        credit_cycle_days: 15,
        current_balance_inr: 6500,
        oldest_unpaid_date: daysFromToday(-10),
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
        created_at: daysFromToday(-18),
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
    undo_stack: [],
  };
}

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
    Array.isArray(db.utility_bills)
  );
}

async function ensureDatabaseFile(): Promise<BakeryDatabase> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (isValidDatabase(parsed)) {
      if (!Array.isArray(parsed.undo_stack)) {
        parsed.undo_stack = [];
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

async function writeDatabase(db: BakeryDatabase): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export async function getBakeryState(): Promise<BakeryDatabase> {
  return withLock(() => ensureDatabaseFile());
}

export async function resetBakeryState(): Promise<BakeryDatabase> {
  return withLock(async () => {
    const seed = createSeedDatabase();
    await writeDatabase(seed);
    return seed;
  });
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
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

  if (item.qty_in_stock < qty) {
    return {
      status: "BLOCKED",
      reason: `Insufficient stock for ${item.name}: requested ${qty} ${item.unit}, only ${item.qty_in_stock} ${item.unit} available.`,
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
      stock_available: item.qty_in_stock,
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
      stock_available: item.qty_in_stock,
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
      stock_available: item.qty_in_stock,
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
    stock_available: item.qty_in_stock,
  };
}

function applyCreditSaleMutation(
  db: BakeryDatabase,
  buyerName: string,
  itemName: string,
  qty: number,
  allowCreditOverride: boolean
): { entry: KhataEntry; item: BakedProductItem; buyer: Retailer } {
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
  if (item.qty_in_stock < qty) {
    throw new Error(
      `Insufficient stock for ${item.name}: requested ${qty} ${item.unit}, available ${item.qty_in_stock} ${item.unit}.`
    );
  }

  if (!allowCreditOverride) {
    const check = evaluateStockAndCredit(db, buyer.name, item.name, qty);
    if (check.status === "BLOCKED") {
      throw new Error(check.reason || "Credit check blocked.");
    }
  }

  const amountInr = Math.round(item.selling_price_inr * qty);
  const nowIso = new Date().toISOString();
  const prevOldestDate = buyer.oldest_unpaid_date;

  if (buyer.current_balance_inr <= 0) {
    buyer.oldest_unpaid_date = nowIso;
  }
  buyer.current_balance_inr += amountInr;
  item.qty_in_stock -= qty;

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

  db.undo_stack = db.undo_stack ?? [];
  db.undo_stack.push({
    undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "retailer_credit_sale",
    summary: `Reversed ${qty} ${item.unit} ${item.name} credit sale to ${buyer.name}`,
    txn_id: entry.txn_id,
    item_id: item.item_id,
    qty,
    buyer_id: buyer.buyer_id,
    amount_inr: amountInr,
    prev_oldest_unpaid_date: prevOldestDate,
  });

  return { entry, item, buyer };
}

export async function commitCreditSale(
  buyerName: string,
  itemName: string,
  qty: number,
  options?: { allowCreditOverride?: boolean }
) {
  return withLock(async () => {
    const db = await ensureDatabaseFile();
    const { entry, item, buyer } = applyCreditSaleMutation(
      db,
      buyerName,
      itemName,
      qty,
      Boolean(options?.allowCreditOverride)
    );
    await writeDatabase(db);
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
    const db = await ensureDatabaseFile();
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

    db.approval_queue.unshift(request);
    await writeDatabase(db);
    return { request, state: db };
  });
}

export async function resolveApprovalRequest(
  requestId: string,
  decision: "approved" | "rejected"
) {
  return withLock(async () => {
    const db = await ensureDatabaseFile();
    const request = db.approval_queue.find((r) => r.request_id === requestId);
    if (!request) {
      throw new Error(`Approval request "${requestId}" not found.`);
    }
    if (request.status !== "pending") {
      throw new Error(`Approval request "${requestId}" is already ${request.status}.`);
    }

    if (decision === "rejected") {
      request.status = "rejected";
      await writeDatabase(db);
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
    await writeDatabase(db);
    return { request, entry, state: db };
  });
}

export type StockOrPaymentActionType =
  | "supplier_stock_in"
  | "baked_batch_in"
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
    const db = await ensureDatabaseFile();
    if (!Number.isFinite(qtyOrAmount) || qtyOrAmount <= 0) {
      throw new Error("Quantity or amount must be greater than zero.");
    }

    db.undo_stack = db.undo_stack ?? [];

    if (actionType === "supplier_stock_in") {
      // Strictly add only to raw_materials
      const rawItem = findByName(db.raw_materials, itemOrMode);
      if (!rawItem) {
        throw new Error(
          `Raw material "${itemOrMode}" not found. Supplier deliveries only update Raw Materials.`
        );
      }
      const supplier = findByName(db.suppliers, partyName || rawItem.preferred_supplier);
      rawItem.qty_in_stock += qtyOrAmount;
      const addedValueInr = Math.round(rawItem.purchase_cost_inr * qtyOrAmount);
      if (supplier) {
        supplier.pending_payable_inr += addedValueInr;
      }

      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "supplier_stock_in",
        summary: `Reversed +${qtyOrAmount} ${rawItem.unit} ${rawItem.name} delivery from ${supplier?.name ?? partyName}`,
        item_id: rawItem.item_id,
        qty: qtyOrAmount,
        supplier_id: supplier?.supplier_id,
        amount_inr: addedValueInr,
      });

      await writeDatabase(db);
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
      // Strictly add only to baked_products
      const bakedItem = findByName(db.baked_products, itemOrMode);
      if (!bakedItem) {
        throw new Error(`Baked product "${itemOrMode}" not found.`);
      }
      bakedItem.qty_in_stock += qtyOrAmount;

      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "baked_batch_in",
        summary: `Reversed fresh batch +${qtyOrAmount} ${bakedItem.unit} ${bakedItem.name}`,
        item_id: bakedItem.item_id,
        qty: qtyOrAmount,
      });

      await writeDatabase(db);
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

    if (actionType === "supplier_payment") {
      const supplier = findByName(db.suppliers, partyName);
      if (!supplier) {
        throw new Error(`Supplier "${partyName}" not found.`);
      }
      const requestedPay = Math.round(qtyOrAmount);
      const actualPaid = Math.min(requestedPay, supplier.pending_payable_inr || requestedPay);
      supplier.pending_payable_inr = Math.max(0, supplier.pending_payable_inr - actualPaid);

      const mode = parsePaymentMode(itemOrMode, "UPI");
      const entry: KhataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "out",
        category: "supplier_payment",
        party_name: supplier.name,
        description: `Supplier payment to ${supplier.name} via ${mode}`,
        amount_inr: actualPaid,
        payment_mode: mode,
        status: "committed",
        created_at: new Date().toISOString(),
      };
      db.khata_entries.push(entry);

      db.undo_stack.push({
        undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "supplier_payment",
        summary: `Reversed ₹${actualPaid.toLocaleString("en-IN")} payment to ${supplier.name}`,
        txn_id: entry.txn_id,
        supplier_id: supplier.supplier_id,
        amount_inr: actualPaid,
      });

      await writeDatabase(db);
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
      const prevOldestDate = buyer.oldest_unpaid_date;
      buyer.current_balance_inr = Math.max(0, buyer.current_balance_inr - paymentInr);
      if (buyer.current_balance_inr === 0) {
        buyer.oldest_unpaid_date = new Date().toISOString();
      }

      const mode = parsePaymentMode(itemOrMode, "UPI");
      const entry: KhataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "in",
        category: "retailer_payment",
        party_name: buyer.name,
        description: `Retailer credit settlement via ${mode}`,
        amount_inr: paymentInr,
        payment_mode: mode,
        status: "committed",
        created_at: new Date().toISOString(),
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
      });

      await writeDatabase(db);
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
    db.khata_entries.push(entry);

    db.undo_stack.push({
      undo_id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "counter_collection",
      summary: `Reversed EOD counter collection ₹${amountInr.toLocaleString("en-IN")}`,
      txn_id: entry.txn_id,
      amount_inr: amountInr,
    });

    await writeDatabase(db);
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
    const db = await ensureDatabaseFile();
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
      const prevStatus = existing.status;
      existing.status = "paid";
      if (amountInr && amountInr > 0) {
        existing.amount_inr = Math.round(amountInr);
      }

      const entry: KhataEntry = {
        txn_id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        direction: "out",
        category: "utility_payment",
        party_name: existing.name,
        description: `Utility bill payment — ${existing.name}`,
        amount_inr: existing.amount_inr,
        payment_mode: "UPI",
        status: "committed",
        created_at: new Date().toISOString(),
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

      await writeDatabase(db);
      return {
        action,
        bill: existing,
        entry,
        due_bills: db.utility_bills.filter((b) => b.status === "due"),
        state: db,
      };
    }

    if (existing) {
      if (amountInr && amountInr > 0) {
        existing.amount_inr = Math.round(amountInr);
      }
      existing.status = "due";
      await writeDatabase(db);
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
    db.utility_bills.push(newBill);
    await writeDatabase(db);
    return {
      action,
      bill: newBill,
      due_bills: db.utility_bills.filter((b) => b.status === "due"),
      state: db,
    };
  });
}

export async function undoLastAction() {
  return withLock(async () => {
    const db = await ensureDatabaseFile();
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
            if (record.prev_oldest_unpaid_date) {
              buyer.oldest_unpaid_date = record.prev_oldest_unpaid_date;
            }
          }
          const item = db.baked_products.find((i) => i.item_id === record.item_id);
          if (item && record.qty) {
            item.qty_in_stock += record.qty;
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
          }
          break;
        }
        case "baked_batch_in": {
          const bakedItem = db.baked_products.find((i) => i.item_id === record.item_id);
          if (bakedItem && record.qty) {
            bakedItem.qty_in_stock = Math.max(0, bakedItem.qty_in_stock - record.qty);
          }
          break;
        }
        case "supplier_payment": {
          const supplier = db.suppliers.find((s) => s.supplier_id === record.supplier_id);
          if (supplier && record.amount_inr) {
            supplier.pending_payable_inr += record.amount_inr;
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
        case "counter_collection": {
          // Marking the khata_entries record as "undone" reverses the cashflow entry
          break;
        }
      }

      await writeDatabase(db);
      return {
        undone_record: record,
        undone_entry: undoneEntry,
        state: db,
      };
    }

    // Fallback for seeded khata_entries if no live undo_stack entries exist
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

    await writeDatabase(db);
    return {
      undone_record: {
        undo_id: `undo_fallback_${Date.now()}`,
        kind: committed.category,
        summary: `Reversed ${committed.party_name} (${committed.description})`,
        txn_id: committed.txn_id,
        amount_inr: committed.amount_inr,
      },
      undone_entry: committed,
      state: db,
    };
  });
}
