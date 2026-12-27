import { NextResponse } from "next/server";
import {
  captureOvernightOrder,
  checkStockAndCredit,
  commitCreditSale,
  commitScannedBill,
  dispatchOvernightOrders,
  generateDeliveryChallan,
  getBakeryState,
  getCreditReminders,
  getDailyProfitAndCashflowPulse,
  getGstAndAccountantSummary,
  getInventoryStatus,
  getMorningBriefing,
  getPartyBalance,
  getPendingPaymentsSummary,
  logOrCheckUtilityBill,
  logProductionBatch,
  logStockOrPayment,
  prepareWhatsAppNudge,
  recordDayEndCloseout,
  requestOwnerApproval,
  resolveApprovalRequest,
  undoLastAction,
  updateBakeryUpiId,
  updateRetailerContact,
  type KhataPaymentMode,
  type NudgeLanguage,
  type OvernightOrderSource,
  type ScannedBillDocType,
  type ScannedBillLineItem,
  type ScannedItemInventoryCategory,
  type StockOrPaymentActionType,
  type WastageDisposition,
} from "@/lib/bakeryStore";

type ToolArgs = Record<string, unknown>;

const VALID_STOCK_OR_PAYMENT_ACTIONS: readonly StockOrPaymentActionType[] = [
  "supplier_stock_in",
  "baked_batch_in",
  "counter_sale",
  "supplier_payment",
  "b2b_payment",
  "counter_collection",
];

function str(args: ToolArgs, key: string, fallback = ""): string {
  const v = args[key];
  return typeof v === "string" ? v : fallback;
}

function num(args: ToolArgs, key: string, fallback = 0): number {
  const v = args[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export async function POST(request: Request) {
  const start = performance.now();
  try {
    const body = (await request.json()) as {
      tool?: string;
      args?: ToolArgs;
    } & ToolArgs;

    const tool = body.tool;
    const args: ToolArgs =
      body.args && typeof body.args === "object" ? body.args : body;

    if (!tool || typeof tool !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing required 'tool' name" },
        { status: 400 }
      );
    }

    switch (tool) {
      case "captureOvernightOrder": {
        const retailerName =
          str(args, "retailerName") || str(args, "retailer_name");
        const rawItems = Array.isArray(args.items) ? args.items : [];
        const items = rawItems
          .filter((entry): entry is Record<string, unknown> =>
            Boolean(entry && typeof entry === "object")
          )
          .map((entry) => ({
            itemName:
              typeof entry.itemName === "string"
                ? entry.itemName
                : typeof entry.item_name === "string"
                ? entry.item_name
                : "",
            quantity: Number(entry.quantity ?? entry.qty ?? 0),
          }));
        const language = str(args, "language", "en-IN");
        const source: OvernightOrderSource =
          str(args, "source") === "desk" ? "desk" : "voice";
        const outcome = await captureOvernightOrder({
          retailerName,
          items,
          language,
          source,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getMorningBriefing": {
        const outcome = await getMorningBriefing();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "dispatchOvernightOrders": {
        const outcome = await dispatchOvernightOrders();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "prepareWhatsAppNudge": {
        const partyName =
          str(args, "partyName") || str(args, "party_name") || str(args, "retailerName");
        const rawLang = str(args, "language");
        const language: NudgeLanguage | undefined =
          rawLang === "kn" || rawLang === "hi" || rawLang === "en"
            ? rawLang
            : undefined;
        const outcome = await prepareWhatsAppNudge({ partyName, language });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "generateDeliveryChallan": {
        const partyName =
          str(args, "partyName") || str(args, "party_name") || str(args, "retailerName");
        const challanNumber = str(args, "challanNumber");
        const rawItems = Array.isArray(args.items) ? args.items : undefined;
        const items = rawItems
          ?.filter((entry): entry is Record<string, unknown> =>
            Boolean(entry && typeof entry === "object")
          )
          .map((entry) => ({
            itemName:
              typeof entry.itemName === "string"
                ? entry.itemName
                : typeof entry.item_name === "string"
                ? entry.item_name
                : "",
            quantity: Number(entry.quantity ?? entry.qty ?? 0),
          }));
        const outcome = await generateDeliveryChallan({
          partyName,
          challanNumber: challanNumber || undefined,
          items,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "updateRetailerContact": {
        const buyerId = str(args, "buyerId") || str(args, "buyer_id");
        const partyName = str(args, "partyName") || str(args, "party_name");
        const phone = str(args, "phone");
        const rawLang = str(args, "preferredLanguage") || str(args, "language");
        const preferredLanguage: NudgeLanguage | undefined =
          rawLang === "kn" || rawLang === "hi" || rawLang === "en"
            ? rawLang
            : undefined;
        const outcome = await updateRetailerContact({
          buyerId: buyerId || undefined,
          partyName: partyName || undefined,
          phone,
          preferredLanguage,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "commitScannedBill": {
        const rawDocType = str(args, "documentType");
        const documentType: ScannedBillDocType =
          rawDocType === "supplier_challan" ||
          rawDocType === "utility_bill" ||
          rawDocType === "expense_slip"
            ? rawDocType
            : "expense_slip";
        const partyOrBillerName =
          str(args, "partyOrBillerName") || str(args, "party_name");
        const billDate = str(args, "billDate");
        const rawItems = Array.isArray(args.items) ? args.items : [];
        const items: ScannedBillLineItem[] = rawItems
          .filter((entry): entry is Record<string, unknown> =>
            Boolean(entry && typeof entry === "object")
          )
          .map((entry) => {
            const cat = entry.inventoryCategory;
            const inventoryCategory: ScannedItemInventoryCategory =
              cat === "raw_material" ||
              cat === "baked_product" ||
              cat === "non_inventory"
                ? cat
                : "non_inventory";
            const quantity = Number(entry.quantity ?? 0);
            const unitPrice = Number(entry.unitPrice ?? 0);
            const lineTotal = Number(entry.lineTotal ?? quantity * unitPrice);
            return {
              name: typeof entry.name === "string" ? entry.name : "",
              quantity: Number.isFinite(quantity) ? quantity : 0,
              unit: typeof entry.unit === "string" ? entry.unit : "unit",
              unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
              lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0,
              inventoryCategory,
            };
          });
        const totalAmountInr = num(args, "totalAmountInr");
        const markAsPaid = Boolean(args.markAsPaid);
        const rawMode = str(args, "paymentMode");
        const paymentMode: KhataPaymentMode | undefined =
          rawMode === "Cash" || rawMode === "UPI" || rawMode === "Credit"
            ? rawMode
            : undefined;
        const confidenceNotes = str(args, "confidenceNotes");

        const outcome = await commitScannedBill({
          documentType,
          partyOrBillerName,
          billDate,
          items,
          totalAmountInr,
          markAsPaid,
          paymentMode,
          confidenceNotes,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "listAllInventory": {
        const outcome = await getInventoryStatus(undefined);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "logProductionBatch": {
        const itemName = str(args, "itemName") || str(args, "item_name");
        const quantityProduced =
          num(args, "quantityProduced") || num(args, "qty") || num(args, "quantity");
        const notes = str(args, "notes");
        const outcome = await logProductionBatch({
          itemName,
          quantityProduced,
          notes: notes || undefined,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "recordDayEndCloseout": {
        const itemName = str(args, "itemName") || str(args, "item_name");
        const quantity =
          num(args, "quantity") || num(args, "qty");
        const rawDisp = str(args, "disposition");
        const disposition: WastageDisposition =
          rawDisp === "clearance_discount"
            ? "clearance_discount"
            : "wastage_spoiled";
        const discountedUnitPriceRaw = num(args, "discountedUnitPrice");
        const notes = str(args, "notes");
        const outcome = await recordDayEndCloseout({
          itemName,
          quantity,
          disposition,
          discountedUnitPrice:
            discountedUnitPriceRaw > 0 ? discountedUnitPriceRaw : undefined,
          notes: notes || undefined,
        });
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "checkItemStock": {
        const itemName = str(args, "itemName") || str(args, "item_name");
        const outcome = await getInventoryStatus(itemName || undefined);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "checkPartyBalance": {
        const partyName = str(args, "partyName") || str(args, "party_name");
        const rawRole = str(args, "role");
        const role =
          rawRole === "retailer" || rawRole === "supplier"
            ? rawRole
            : undefined;
        const outcome = await getPartyBalance(partyName || undefined, role);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getFinancialOverview": {
        const outcome = await getPendingPaymentsSummary();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getDailyProfitAndCashflowPulse": {
        const outcome = await getDailyProfitAndCashflowPulse();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getGstAndAccountantSummary": {
        const outcome = await getGstAndAccountantSummary();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getCreditReminders": {
        const outcome = await getCreditReminders();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "updateBakeryUpiId": {
        const bakeryUpiId = str(args, "bakeryUpiId") || str(args, "upiId");
        const outcome = await updateBakeryUpiId(bakeryUpiId);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getInventoryStatus": {
        const itemName = str(args, "item_name");
        const outcome = await getInventoryStatus(itemName || undefined);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getPartyBalance": {
        const partyName = str(args, "party_name");
        const rawRole = str(args, "role");
        const role =
          rawRole === "retailer" || rawRole === "supplier"
            ? rawRole
            : undefined;
        const outcome = await getPartyBalance(partyName || undefined, role);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "getPendingPaymentsSummary": {
        const outcome = await getPendingPaymentsSummary();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "check_stock_and_credit": {
        const buyerName = str(args, "buyer_name");
        const itemName = str(args, "item_name");
        const qty = num(args, "qty");
        const result = await checkStockAndCredit(buyerName, itemName, qty);
        const state = await getBakeryState();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "commit_credit_sale": {
        const buyerName = str(args, "buyer_name");
        const itemName = str(args, "item_name");
        const qty = num(args, "qty");
        const allowCreditOverride = Boolean(args.allow_credit_override);
        const { entry, item, buyer, state } = await commitCreditSale(
          buyerName,
          itemName,
          qty,
          { allowCreditOverride }
        );
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        return NextResponse.json({
          ok: true,
          tool,
          latency_ms,
          result: { entry, item, buyer },
          state,
        });
      }

      case "request_owner_approval": {
        const buyerName = str(args, "buyer_name");
        const itemName = str(args, "item_name");
        const qty = num(args, "qty");
        const reason = str(args, "reason", "Owner approval requested by dispatch");
        const { request: approvalReq, state } = await requestOwnerApproval(
          buyerName,
          itemName,
          qty,
          reason
        );
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        return NextResponse.json({
          ok: true,
          tool,
          latency_ms,
          result: { request: approvalReq },
          state,
        });
      }

      case "log_stock_or_payment": {
        const actionType = str(args, "action_type") as StockOrPaymentActionType;
        if (!VALID_STOCK_OR_PAYMENT_ACTIONS.includes(actionType)) {
          return NextResponse.json(
            {
              ok: false,
              error: `Invalid action_type "${actionType}". Expected one of: ${VALID_STOCK_OR_PAYMENT_ACTIONS.join(", ")}.`,
            },
            { status: 400 }
          );
        }
        const partyName = str(args, "party_name");
        const itemOrMode = str(args, "item_or_mode");
        const qtyOrAmount = num(args, "qty_or_amount");
        const outcome = await logStockOrPayment(
          actionType,
          partyName,
          itemOrMode,
          qtyOrAmount
        );
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "log_or_check_utility_bill": {
        const billName = str(args, "bill_name");
        const action = (str(args, "action", "check") || "check") as
          | "check"
          | "pay"
          | "log";
        const amountInr =
          args.amount_inr !== undefined ? num(args, "amount_inr") : undefined;
        const outcome = await logOrCheckUtilityBill(billName, action, amountInr);
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        const { state, ...result } = outcome;
        return NextResponse.json({ ok: true, tool, latency_ms, result, state });
      }

      case "undo_last_action": {
        const { undone_record, undone_entry, state } = await undoLastAction();
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        return NextResponse.json({
          ok: true,
          tool,
          latency_ms,
          result: { undone_record, undone_entry },
          state,
        });
      }

      case "resolve_approval": {
        const requestId = str(args, "request_id");
        const decision = str(args, "decision") as "approved" | "rejected";
        if (decision !== "approved" && decision !== "rejected") {
          return NextResponse.json(
            { ok: false, error: `Invalid decision "${decision}".` },
            { status: 400 }
          );
        }
        const { request: resolved, entry, state } = await resolveApprovalRequest(
          requestId,
          decision
        );
        const latency_ms = Math.max(1, Math.round(performance.now() - start));
        return NextResponse.json({
          ok: true,
          tool,
          latency_ms,
          result: { request: resolved, entry },
          state,
        });
      }

      default:
        return NextResponse.json(
          { ok: false, error: `Unknown tool "${tool}"` },
          { status: 400 }
        );
    }
  } catch (err) {
    const latency_ms = Math.max(1, Math.round(performance.now() - start));
    const message = err instanceof Error ? err.message : "Tool execution failed";
    return NextResponse.json(
      { ok: false, latency_ms, error: message },
      { status: 400 }
    );
  }
}
