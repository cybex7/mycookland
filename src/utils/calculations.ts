/**
 * Pure financial and batch-scaling calculation engine for Nooshinpaz (نوشین‌پز).
 *
 * All pricing math lives exclusively here so Tab 1 (Production Calculator),
 * Tab 2 (Recipe Builder & List), and Tab 4 (CSV Exports) never drift out of sync.
 */

import type {
  GlobalSettings,
  MaterialItem,
  ProductionCalculation,
  Recipe,
  RecipeLineItem,
  ScaledLineItem,
} from '../types';

/**
 * Normalizes a material's purchase price to its per-unit cost (`packagePrice / packageSize`).
 * Example: a 5 kg spice bag bought for 500,000 Toman yields 100,000 Toman per 1 kg.
 */
export function getMaterialUnitPrice(material: MaterialItem): number {
  if (!material || !Number.isFinite(material.packageSize) || material.packageSize <= 0) {
    return 0;
  }
  if (!Number.isFinite(material.packagePrice) || material.packagePrice < 0) {
    return 0;
  }
  return material.packagePrice / material.packageSize;
}

/** Builds an O(1) lookup map from material ID to live MaterialItem. */
export function buildMaterialsMap(
  materials: MaterialItem[]
): Map<string, MaterialItem> {
  const map = new Map<string, MaterialItem>();
  for (const item of materials) {
    map.set(item.id, item);
  }
  return map;
}

/**
 * Scales a recipe's line items proportionally by `scaleFactor` using live material prices.
 * Gracefully flags lines whose referenced material was deleted (`isMissingMaterial: true`).
 */
function scaleLineItems(
  items: RecipeLineItem[],
  scaleFactor: number,
  materialsMap: Map<string, MaterialItem>,
  fallbackCategory: 'raw_material' | 'production_cost'
): ScaledLineItem[] {
  return items.map((line) => {
    const material = materialsMap.get(line.materialId);
    const baseQty = Number.isFinite(line.quantity) && line.quantity > 0 ? line.quantity : 0;
    const requiredAmount = baseQty * scaleFactor;

    if (!material) {
      return {
        id: line.id,
        materialId: line.materialId,
        name: 'ماده حذف‌شده (نیاز به انتخاب مجدد)',
        category: fallbackCategory,
        unit: 'kg',
        unitPrice: 0,
        baseQuantity: baseQty,
        requiredAmount,
        totalCost: 0,
        isMissingMaterial: true,
      };
    }

    const unitPrice = getMaterialUnitPrice(material);
    const totalCost = requiredAmount * unitPrice;

    return {
      id: line.id,
      materialId: material.id,
      name: material.name,
      category: material.category,
      unit: material.unit,
      unitPrice,
      baseQuantity: baseQty,
      requiredAmount,
      totalCost,
      isMissingMaterial: false,
    };
  });
}

/**
 * Computes scaled ingredient requirements, batch totals, overhead, per-kg cost,
 * selling price, and net profit for a target production weight (`targetYieldKg`).
 *
 * Pricing formulas:
 * - Markup (default): `sellingPricePerKg = costPerKg * (1 + profit% / 100)`
 * - Margin: `sellingPricePerKg = costPerKg / (1 - min(profit%, 95) / 100)`
 */
export function calculateProduction(
  recipe: Recipe,
  targetYieldKg: number,
  materialsMap: Map<string, MaterialItem>,
  settings: GlobalSettings
): ProductionCalculation {
  const safeBaseYield = recipe.baseYieldKg > 0 ? recipe.baseYieldKg : 1;
  const safeTargetYield = Number.isFinite(targetYieldKg) && targetYieldKg > 0 ? targetYieldKg : 0;
  const scaleFactor = safeTargetYield / safeBaseYield;

  const ingredientRows = scaleLineItems(
    recipe.ingredients,
    scaleFactor,
    materialsMap,
    'raw_material'
  );
  const additionalCostRows = scaleLineItems(
    recipe.additionalCosts,
    scaleFactor,
    materialsMap,
    'production_cost'
  );

  // Direct costs = raw food materials + casings/packaging/labor
  const rawMaterialsCost = ingredientRows.reduce((sum, row) => sum + row.totalCost, 0);
  const additionalCostsTotal = additionalCostRows.reduce((sum, row) => sum + row.totalCost, 0);
  const directCost = rawMaterialsCost + additionalCostsTotal;

  // Resolve effective percentages (recipe-level override vs. GlobalSettings defaults)
  const overheadPercent =
    recipe.overrideMargins && typeof recipe.customOverheadPercent === 'number'
      ? Math.max(0, recipe.customOverheadPercent)
      : Math.max(0, settings.overheadPercent);

  const rawProfitPercent =
    recipe.overrideMargins && typeof recipe.customProfitPercent === 'number'
      ? Math.max(0, recipe.customProfitPercent)
      : Math.max(0, settings.profitPercent);

  // Guard Margin divisor (`1 - profit/100`) strictly above 0 by clamping at 95%
  const profitPercent =
    settings.pricingMode === 'margin'
      ? Math.min(rawProfitPercent, 95)
      : rawProfitPercent;

  const overheadCost = directCost * (overheadPercent / 100);
  const totalBatchCost = directCost + overheadCost;
  const costPerKg = safeTargetYield > 0 ? totalBatchCost / safeTargetYield : 0;

  let sellingPricePerKg = costPerKg;
  if (settings.pricingMode === 'margin') {
    const denominator = 1 - profitPercent / 100;
    sellingPricePerKg = denominator > 0 ? costPerKg / denominator : costPerKg;
  } else {
    sellingPricePerKg = costPerKg * (1 + profitPercent / 100);
  }

  const profitPerKg = sellingPricePerKg - costPerKg;
  const totalBatchRevenue = sellingPricePerKg * safeTargetYield;
  const totalBatchProfit = profitPerKg * safeTargetYield;

  return {
    recipeId: recipe.id,
    recipeName: recipe.name,
    baseYieldKg: safeBaseYield,
    targetYieldKg: safeTargetYield,
    scaleFactor,
    ingredientRows,
    additionalCostRows,
    rawMaterialsCost,
    additionalCostsTotal,
    directCost,
    overheadPercent,
    profitPercent,
    pricingMode: settings.pricingMode,
    overheadCost,
    totalBatchCost,
    costPerKg,
    sellingPricePerKg,
    profitPerKg,
    totalBatchRevenue,
    totalBatchProfit,
  };
}
