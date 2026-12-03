import type { BakedProductUnit, RawMaterialItem } from "@/lib/bakeryStore";

export interface RecipeIngredientSpec {
  ingredientName: string;
  matchKeywords: string[];
  /** Quantity needed per `referenceBatchQty` of the baked product, expressed in `recipeUnit` */
  qtyPerReferenceBatch: number;
  recipeUnit: "kg" | "L" | "pcs";
  optional?: boolean;
}

export interface BakeryProductRecipe {
  productName: string;
  aliases: string[];
  unit: BakedProductUnit;
  referenceBatchQty: number;
  defaultSellingPriceInr: number;
  ingredients: RecipeIngredientSpec[];
}

export interface BatchIngredientCalculationLine {
  ingredientName: string;
  matchedRawItemId: string | null;
  matchedRawItemName: string | null;
  recipeUnit: "kg" | "L" | "pcs";
  requiredRecipeQty: number;
  stockUnit: string | null;
  deductedStockQty: number;
  availableStockQty: number;
  shortfallStockQty: number;
  unitPackSizeInRecipeUnits: number;
  estimatedCostInr: number;
  optional: boolean;
  status: "deduct" | "shortfall" | "skipped_missing";
  note?: string;
}

export interface BatchIngredientsResult {
  recipeFound: boolean;
  bakedProductName: string;
  quantityProduced: number;
  referenceBatchQty: number;
  ingredients: BatchIngredientCalculationLine[];
  deductedLines: BatchIngredientCalculationLine[];
  warnings: string[];
  totalEstimatedCostInr: number;
  estimatedUnitCostInr: number;
}

export interface BatchUnitCostEstimate {
  recipeFound: boolean;
  totalBatchCostInr: number;
  costPerUnitInr: number;
  matchedIngredientsCount: number;
}

export function getDefaultShelfLifeHours(productName: string): number {
  const q = normalizeName(productName);
  if (
    q.includes("puff") ||
    q.includes("cream") ||
    q.includes("pastry") ||
    q.includes("cake")
  ) {
    return 24;
  }
  if (q.includes("rusk") || q.includes("biscuit") || q.includes("cookie")) {
    return 336;
  }
  return 48;
}

export interface BakedFreshnessInfo {
  shelfLifeHours: number;
  remainingHours: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
}

export function getBakedFreshnessStatus(
  item: { name: string; shelfLifeHours?: number; lastBakedAt?: string },
  referenceNowMs: number
): BakedFreshnessInfo {
  const shelfLifeHours =
    item.shelfLifeHours && item.shelfLifeHours > 0
      ? item.shelfLifeHours
      : getDefaultShelfLifeHours(item.name);

  if (!item.lastBakedAt || referenceNowMs <= 0) {
    return {
      shelfLifeHours,
      remainingHours: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  const bakedMs = new Date(item.lastBakedAt).getTime();
  if (Number.isNaN(bakedMs)) {
    return {
      shelfLifeHours,
      remainingHours: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  const elapsedHours = (referenceNowMs - bakedMs) / (1000 * 60 * 60);
  const remainingHours = Math.round((shelfLifeHours - elapsedHours) * 10) / 10;
  return {
    shelfLifeHours,
    remainingHours,
    isExpired: remainingHours <= 0,
    isExpiringSoon: remainingHours <= 6,
  };
}

export function roundQty3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export const BAKERY_PRODUCT_RECIPES: BakeryProductRecipe[] = [
  {
    productName: "Buns",
    aliases: ["bun", "sweet bun", "cream bun", "milk bun"],
    unit: "pcs",
    referenceBatchQty: 100,
    defaultSellingPriceInr: 15,
    ingredients: [
      {
        ingredientName: "Maida",
        matchKeywords: ["maida", "flour"],
        qtyPerReferenceBatch: 6,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sugar",
        matchKeywords: ["sugar", "sakkare"],
        qtyPerReferenceBatch: 0.6,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sunflower Oil",
        matchKeywords: ["sunflower oil", "cooking oil", "oil"],
        qtyPerReferenceBatch: 0.25,
        recipeUnit: "L",
      },
      {
        ingredientName: "Instant Dry Yeast",
        matchKeywords: ["yeast", "instant dry yeast"],
        qtyPerReferenceBatch: 0.12,
        recipeUnit: "kg",
        optional: true,
      },
      {
        ingredientName: "Butter",
        matchKeywords: ["butter", "unsalted butter"],
        qtyPerReferenceBatch: 0.5,
        recipeUnit: "kg",
        optional: true,
      },
    ],
  },
  {
    productName: "Paneer Puff",
    aliases: ["puff", "veg puff", "paneer puffs", "khara puff"],
    unit: "pcs",
    referenceBatchQty: 100,
    defaultSellingPriceInr: 25,
    ingredients: [
      {
        ingredientName: "Maida",
        matchKeywords: ["maida", "flour"],
        qtyPerReferenceBatch: 5,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Nandini Ghee / Butter",
        matchKeywords: ["ghee", "nandini ghee", "butter", "margarine"],
        qtyPerReferenceBatch: 1.2,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sunflower Oil",
        matchKeywords: ["sunflower oil", "oil"],
        qtyPerReferenceBatch: 0.8,
        recipeUnit: "L",
      },
      {
        ingredientName: "Fresh Paneer",
        matchKeywords: ["paneer"],
        qtyPerReferenceBatch: 2.5,
        recipeUnit: "kg",
        optional: true,
      },
    ],
  },
  {
    productName: "Dilpasand",
    aliases: ["dil pasand", "sweet dilpasand"],
    unit: "pcs",
    referenceBatchQty: 50,
    defaultSellingPriceInr: 60,
    ingredients: [
      {
        ingredientName: "Maida",
        matchKeywords: ["maida", "flour"],
        qtyPerReferenceBatch: 4,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sugar",
        matchKeywords: ["sugar", "sakkare"],
        qtyPerReferenceBatch: 2.2,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Nandini Ghee",
        matchKeywords: ["ghee", "nandini ghee", "butter"],
        qtyPerReferenceBatch: 1.0,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Tutti Frutti & Coconut",
        matchKeywords: ["tutti", "coconut", "copra"],
        qtyPerReferenceBatch: 1.5,
        recipeUnit: "kg",
        optional: true,
      },
    ],
  },
  {
    productName: "Rusk",
    aliases: ["milk rusk", "toast rusk", "rusks", "suji rusk"],
    unit: "pcs",
    referenceBatchQty: 100,
    defaultSellingPriceInr: 20,
    ingredients: [
      {
        ingredientName: "Maida",
        matchKeywords: ["maida", "flour"],
        qtyPerReferenceBatch: 8,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sugar",
        matchKeywords: ["sugar", "sakkare"],
        qtyPerReferenceBatch: 1.6,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sunflower Oil",
        matchKeywords: ["sunflower oil", "oil"],
        qtyPerReferenceBatch: 0.6,
        recipeUnit: "L",
      },
      {
        ingredientName: "Instant Dry Yeast",
        matchKeywords: ["yeast", "instant dry yeast"],
        qtyPerReferenceBatch: 0.14,
        recipeUnit: "kg",
        optional: true,
      },
    ],
  },
  {
    productName: "Milk Bread",
    aliases: ["bread", "white bread", "sandwich bread", "loaf"],
    unit: "pcs",
    referenceBatchQty: 50,
    defaultSellingPriceInr: 45,
    ingredients: [
      {
        ingredientName: "Maida",
        matchKeywords: ["maida", "flour"],
        qtyPerReferenceBatch: 7,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sugar",
        matchKeywords: ["sugar", "sakkare"],
        qtyPerReferenceBatch: 0.5,
        recipeUnit: "kg",
      },
      {
        ingredientName: "Sunflower Oil",
        matchKeywords: ["sunflower oil", "oil"],
        qtyPerReferenceBatch: 0.3,
        recipeUnit: "L",
      },
      {
        ingredientName: "Instant Dry Yeast",
        matchKeywords: ["yeast", "instant dry yeast"],
        qtyPerReferenceBatch: 0.15,
        recipeUnit: "kg",
        optional: true,
      },
      {
        ingredientName: "Milk Powder / Butter",
        matchKeywords: ["butter", "milk powder", "milk"],
        qtyPerReferenceBatch: 0.4,
        recipeUnit: "kg",
        optional: true,
      },
    ],
  },
];

export function findBakeryRecipe(itemName: string): BakeryProductRecipe | undefined {
  const q = normalizeName(itemName);
  if (!q) return undefined;

  return (
    BAKERY_PRODUCT_RECIPES.find((r) => normalizeName(r.productName) === q) ??
    BAKERY_PRODUCT_RECIPES.find((r) =>
      r.aliases.some((alias) => normalizeName(alias) === q)
    ) ??
    BAKERY_PRODUCT_RECIPES.find(
      (r) =>
        normalizeName(r.productName).includes(q) ||
        q.includes(normalizeName(r.productName)) ||
        r.aliases.some((alias) => q.includes(normalizeName(alias)))
    )
  );
}

/**
 * Infers how many recipe units (kg or L) one inventory stock unit represents.
 * For example, "Maida 50kg" in "bag" -> 50 kg per bag; "Nandini Ghee 15kg Tin" in "tin" -> 15 kg per tin.
 */
function inferPackSizeInRecipeUnits(
  rawItem: RawMaterialItem,
  recipeUnit: "kg" | "L" | "pcs"
): number {
  if (rawItem.unit === "kg" && recipeUnit === "kg") return 1;

  const packMatch = rawItem.name.match(/(\d+(?:\.\d+)?)\s*(kg|l|ltr|litre)\b/i);
  if (packMatch) {
    const num = Number(packMatch[1]);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }

  if (rawItem.unit === "bag") return 50;
  if (rawItem.unit === "tin") return 15;
  return 1;
}

function matchRawMaterialForSpec(
  spec: RecipeIngredientSpec,
  rawMaterials: RawMaterialItem[]
): RawMaterialItem | undefined {
  for (const kw of spec.matchKeywords) {
    const q = normalizeName(kw);
    const exact = rawMaterials.find((r) => normalizeName(r.name) === q);
    if (exact) return exact;
    const partial = rawMaterials.find((r) => normalizeName(r.name).includes(q));
    if (partial) return partial;
  }
  return undefined;
}

export function calculateBatchIngredients(
  itemName: string,
  quantityProduced: number,
  rawMaterials: RawMaterialItem[]
): BatchIngredientsResult {
  const safeQty = Number.isFinite(quantityProduced) && quantityProduced > 0 ? quantityProduced : 0;
  const recipe = findBakeryRecipe(itemName);

  if (!recipe) {
    return {
      recipeFound: false,
      bakedProductName: itemName.trim() || "Unknown Item",
      quantityProduced: safeQty,
      referenceBatchQty: 100,
      ingredients: [],
      deductedLines: [],
      warnings: [
        `No BOM recipe configured for "${itemName.trim() || "Unknown Item"}"; raw materials will not be auto-deducted.`,
      ],
      totalEstimatedCostInr: 0,
      estimatedUnitCostInr: 0,
    };
  }

  const scaleFactor = safeQty / recipe.referenceBatchQty;
  const warnings: string[] = [];
  const ingredients: BatchIngredientCalculationLine[] = [];

  for (const spec of recipe.ingredients) {
    const requiredRecipeQty = roundQty3(spec.qtyPerReferenceBatch * scaleFactor);
    const matched = matchRawMaterialForSpec(spec, rawMaterials);

    if (!matched) {
      const msg = spec.optional
        ? `Optional ingredient "${spec.ingredientName}" (${requiredRecipeQty} ${spec.recipeUnit}) is not in raw stock — skipped.`
        : `Required ingredient "${spec.ingredientName}" (${requiredRecipeQty} ${spec.recipeUnit}) is not in raw stock — skipped.`;
      warnings.push(msg);
      ingredients.push({
        ingredientName: spec.ingredientName,
        matchedRawItemId: null,
        matchedRawItemName: null,
        recipeUnit: spec.recipeUnit,
        requiredRecipeQty,
        stockUnit: null,
        deductedStockQty: 0,
        availableStockQty: 0,
        shortfallStockQty: 0,
        unitPackSizeInRecipeUnits: 1,
        estimatedCostInr: 0,
        optional: Boolean(spec.optional),
        status: "skipped_missing",
        note: msg,
      });
      continue;
    }

    const packSize = inferPackSizeInRecipeUnits(matched, spec.recipeUnit);
    const neededStockQty = roundQty3(requiredRecipeQty / packSize);
    const available = Math.max(0, roundQty3(matched.qty_in_stock));
    const shortfall = Math.max(0, roundQty3(neededStockQty - available));
    const actualDeductStockQty = Math.min(available, neededStockQty);
    const estimatedCostInr = round2(neededStockQty * matched.purchase_cost_inr);

    let note: string | undefined;
    if (shortfall > 0) {
      note = `Low raw stock for ${matched.name}: need ${neededStockQty} ${matched.unit} (${requiredRecipeQty} ${spec.recipeUnit}), only ${available} ${matched.unit} available (shortfall ${shortfall} ${matched.unit}). Clamped at 0.`;
      warnings.push(note);
    }

    ingredients.push({
      ingredientName: spec.ingredientName,
      matchedRawItemId: matched.item_id,
      matchedRawItemName: matched.name,
      recipeUnit: spec.recipeUnit,
      requiredRecipeQty,
      stockUnit: matched.unit,
      deductedStockQty: actualDeductStockQty,
      availableStockQty: available,
      shortfallStockQty: shortfall,
      unitPackSizeInRecipeUnits: packSize,
      estimatedCostInr,
      optional: Boolean(spec.optional),
      status: shortfall > 0 ? "shortfall" : "deduct",
      note,
    });
  }

  const deductedLines = ingredients.filter(
    (line) => line.matchedRawItemId !== null && line.deductedStockQty > 0
  );
  const totalEstimatedCostInr = round2(
    ingredients.reduce((sum, line) => sum + line.estimatedCostInr, 0)
  );
  const estimatedUnitCostInr =
    safeQty > 0 ? round2(totalEstimatedCostInr / safeQty) : 0;

  return {
    recipeFound: true,
    bakedProductName: recipe.productName,
    quantityProduced: safeQty,
    referenceBatchQty: recipe.referenceBatchQty,
    ingredients,
    deductedLines,
    warnings,
    totalEstimatedCostInr,
    estimatedUnitCostInr,
  };
}

export function estimateBatchUnitCost(
  itemName: string,
  quantityProduced: number,
  rawMaterials: RawMaterialItem[]
): BatchUnitCostEstimate {
  const calc = calculateBatchIngredients(itemName, quantityProduced, rawMaterials);
  return {
    recipeFound: calc.recipeFound,
    totalBatchCostInr: calc.totalEstimatedCostInr,
    costPerUnitInr: calc.estimatedUnitCostInr,
    matchedIngredientsCount: calc.ingredients.filter((l) => l.matchedRawItemId !== null).length,
  };
}
