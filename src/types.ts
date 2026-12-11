/**
 * Domain data models and shared TypeScript contracts for Nooshinpaz (نوشین‌پز).
 *
 * Key architectural invariant:
 * - Recipes NEVER store duplicated material prices. Each RecipeLineItem references
 *   a MaterialItem by `materialId`, ensuring automatic live price propagation across
 *   all formulations and batch calculations whenever raw material costs change.
 */

/** Supported measurement units across raw ingredients, packaging, and labor. */
export type UnitType = 'kg' | 'g' | 'm' | 'count' | 'hour';

/** Separates food ingredients from side production costs (casings, packaging, labor). */
export type MaterialCategory = 'raw_material' | 'production_cost';

/**
 * Pricing strategy for converting per-kg cost into selling price:
 * - `'markup'` (default): `costPerKg * (1 + profit% / 100)` — direct-to-consumer friendly
 * - `'margin'`: `costPerKg / (1 - profit% / 100)` — wholesale/discount-safe margin
 */
export type PricingMode = 'margin' | 'markup';

/** Controls whether kitchen prep sheets hide (`'staff'`) or include (`'full'`) financial figures. */
export type PrepSheetMode = 'staff' | 'full';

/** Top-level state-driven navigation tabs (kept state-based for GitHub Pages subpath safety). */
export type TabId = 'calculator' | 'recipes' | 'materials' | 'settings';

/**
 * A single ingredient or workshop cost entry in the Raw Materials Ledger.
 * Unit price is derived dynamically as `packagePrice / packageSize`.
 */
export interface MaterialItem {
  id: string;
  name: string;
  category: MaterialCategory;
  unit: UnitType;
  /** Reference purchase package quantity/weight (e.g., 5 for a 5 kg spice bag). Must be > 0. */
  packageSize: number;
  /** Total purchase price in Toman for `packageSize`. */
  packagePrice: number;
  /** True for pre-populated demo items so users can safely clear sample data. */
  isSample?: boolean;
}

/** A single line inside a recipe referencing a material by ID and quantity for `baseYieldKg`. */
export interface RecipeLineItem {
  id: string;
  materialId: string;
  quantity: number;
}

/** Complete product formulation producing `baseYieldKg` kilograms of finished product. */
export interface Recipe {
  id: string;
  name: string;
  /** Mandatory reference output weight in kilograms (e.g., 10 kg or 400 kg). */
  baseYieldKg: number;
  /** Section A: Raw food ingredients (meat, spices, oil, ice, starch, etc.). */
  ingredients: RecipeLineItem[];
  /** Section B: Optional casings, vacuum bags, chef labor, and worker labor. */
  additionalCosts: RecipeLineItem[];
  /** When true, `customOverheadPercent` and `customProfitPercent` override GlobalSettings. */
  overrideMargins: boolean;
  customOverheadPercent?: number;
  customProfitPercent?: number;
  updatedAt: string;
  isSample?: boolean;
}

/** Workshop-wide default financial percentages and selling-price formula mode. */
export interface GlobalSettings {
  /** Default overhead & equipment depreciation % applied to direct costs (default 20%). */
  overheadPercent: number;
  /** Default target profit % used to compute per-kg selling price (default 25%). */
  profitPercent: number;
  pricingMode: PricingMode;
}

/** Root persisted state stored in localStorage, JSON backups, and Google Sheets. */
export interface WorkshopData {
  /** Schema version used for non-destructive localStorage migrations (current: 2). */
  version: number;
  materials: MaterialItem[];
  recipes: Recipe[];
  settings: GlobalSettings;
}

/** Computed production line item scaled to the user's target batch weight. */
export interface ScaledLineItem {
  id: string;
  materialId: string;
  name: string;
  category: MaterialCategory;
  unit: UnitType;
  unitPrice: number;
  baseQuantity: number;
  requiredAmount: number;
  totalCost: number;
  /** True if the referenced `materialId` was deleted from the Raw Materials Ledger. */
  isMissingMaterial: boolean;
}

/** Complete scaled bill of materials and financial breakdown for a production batch. */
export interface ProductionCalculation {
  recipeId: string;
  recipeName: string;
  baseYieldKg: number;
  targetYieldKg: number;
  /** Proportional scaling ratio (`targetYieldKg / baseYieldKg`). */
  scaleFactor: number;
  ingredientRows: ScaledLineItem[];
  additionalCostRows: ScaledLineItem[];
  rawMaterialsCost: number;
  additionalCostsTotal: number;
  /** Sum of raw materials + additional production costs before overhead. */
  directCost: number;
  overheadPercent: number;
  profitPercent: number;
  pricingMode: PricingMode;
  overheadCost: number;
  /** `directCost + overheadCost` for the entire target batch. */
  totalBatchCost: number;
  costPerKg: number;
  sellingPricePerKg: number;
  profitPerKg: number;
  totalBatchRevenue: number;
  totalBatchProfit: number;
}

/** Transient UI feedback notification rendered in the bottom toast stack. */
export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'warning' | 'error';
}
