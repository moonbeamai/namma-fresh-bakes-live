import type {
  AllCreditRemindersSummary,
  ApprovalRequest,
  BakedProductBatch,
  BakedProductItem,
  BakedProductUnit,
  BakedStockBreakdown,
  BakeryDatabase,
  BatchIngredientCalculationLine,
  BatchIngredientsResult,
  BatchUnitCostEstimate,
  CreditBadgeTone,
  CreditCountdownMetrics,
  CreditCountdownStatus,
  DailyProfitAndCashflowPulse,
  DailyWorkingCapitalSnapshot,
  DeliveryChallanData,
  DeliveryChallanLineComputed,
  DeliveryChallanLineInput,
  GstAndAccountantSummary,
  KhataCategory,
  KhataDirection,
  KhataEntry,
  KhataPaymentMode,
  NudgeLanguage,
  OvernightOrder,
  OvernightOrderItem,
  OvernightOrderSource,
  OvernightOrderStatus,
  RawMaterialItem,
  RawMaterialUnit,
  Retailer,
  RetailerCreditReminderItem,
  ScannedBillDocType,
  ScannedBillExtraction,
  ScannedBillLineItem,
  ScannedItemInventoryCategory,
  StockMovement,
  StockMovementCategory,
  StockMovementChannel,
  StockMovementDirection,
  StorageBackend,
  Supplier,
  SupplierCreditReminderItem,
  UndoRecord,
  UtilityBill,
  WastageDisposition,
  WastageEntry,
  WhatsAppKhataNudgeResult,
} from "@/lib/bakeryStore";

export type {
  AllCreditRemindersSummary,
  ApprovalRequest,
  BakedProductBatch,
  BakedProductItem,
  BakedProductUnit,
  BakedStockBreakdown,
  BakeryDatabase,
  BatchIngredientCalculationLine,
  BatchIngredientsResult,
  BatchUnitCostEstimate,
  CreditBadgeTone,
  CreditCountdownMetrics,
  CreditCountdownStatus,
  DailyProfitAndCashflowPulse,
  DailyWorkingCapitalSnapshot,
  DeliveryChallanData,
  DeliveryChallanLineComputed,
  DeliveryChallanLineInput,
  GstAndAccountantSummary,
  KhataCategory,
  KhataDirection,
  KhataEntry,
  KhataPaymentMode,
  NudgeLanguage,
  OvernightOrder,
  OvernightOrderItem,
  OvernightOrderSource,
  OvernightOrderStatus,
  RawMaterialItem,
  RawMaterialUnit,
  Retailer,
  RetailerCreditReminderItem,
  ScannedBillDocType,
  ScannedBillExtraction,
  ScannedBillLineItem,
  ScannedItemInventoryCategory,
  StockMovement,
  StockMovementCategory,
  StockMovementChannel,
  StockMovementDirection,
  StorageBackend,
  Supplier,
  SupplierCreditReminderItem,
  UndoRecord,
  UtilityBill,
  WastageDisposition,
  WastageEntry,
  WhatsAppKhataNudgeResult,
};

export type UserRole = "Dispatch Staff" | "Bakery Owner";
export type PromptCardType = "Inventory" | "Credit" | "Approval";
export type MicMode = "Hands-Free" | "Hold-to-Talk";
export type RegisterTab = "inventory" | "suppliers" | "retailers" | "khata" | "bills";
export type InventorySubTab = "raw" | "baked";
export type KhataFilter = "all" | "retailers_in" | "counter_sales" | "suppliers_out";

export type FeedStatus =
  | "running"
  | "committed"
  | "blocked"
  | "awaiting_confirmation";

export interface ActionFeedItem {
  id: string;
  tool: string;
  title: string;
  summary: string;
  status: FeedStatus;
  latency_ms?: number;
  timestamp: string;
  meta?: Record<string, string | number>;
}

export interface PendingReadback {
  id: string;
  buyer_name: string;
  item_name: string;
  qty: number;
  unit: string;
  unit_price_inr: number;
  amount_inr: number;
  projected_balance_inr: number;
  spoken_prompt: string;
}
