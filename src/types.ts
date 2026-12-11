export type UnitType = 'kg' | 'g' | 'm' | 'count' | 'hour';

export type MaterialCategory = 'raw_material' | 'production_cost';

export type PricingMode = 'margin' | 'markup';

export type PrepSheetMode = 'staff' | 'full';

export type TabId = 'calculator' | 'recipes' | 'materials' | 'settings';

export interface MaterialItem {
  id: string;
  name: string;
  category: MaterialCategory;
  unit: UnitType;
  packageSize: number;
  packagePrice: number;
  isSample?: boolean;
}

export interface RecipeLineItem {
  id: string;
  materialId: string;
  quantity: number;
}

export interface Recipe {
  id: string;
  name: string;
  baseYieldKg: number;
  ingredients: RecipeLineItem[];
  additionalCosts: RecipeLineItem[];
  overrideMargins: boolean;
  customOverheadPercent?: number;
  customProfitPercent?: number;
  updatedAt: string;
  isSample?: boolean;
}

export interface GlobalSettings {
  overheadPercent: number;
  profitPercent: number;
  pricingMode: PricingMode;
}

export interface WorkshopData {
  version: number;
  materials: MaterialItem[];
  recipes: Recipe[];
  settings: GlobalSettings;
}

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
  isMissingMaterial: boolean;
}

export interface ProductionCalculation {
  recipeId: string;
  recipeName: string;
  baseYieldKg: number;
  targetYieldKg: number;
  scaleFactor: number;
  ingredientRows: ScaledLineItem[];
  additionalCostRows: ScaledLineItem[];
  rawMaterialsCost: number;
  additionalCostsTotal: number;
  directCost: number;
  overheadPercent: number;
  profitPercent: number;
  pricingMode: PricingMode;
  overheadCost: number;
  totalBatchCost: number;
  costPerKg: number;
  sellingPricePerKg: number;
  profitPerKg: number;
  totalBatchRevenue: number;
  totalBatchProfit: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'warning' | 'error';
}
