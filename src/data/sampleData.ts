/**
 * Default global settings and realistic starter dataset for a Persian protein
 * and cold cuts production workshop (سوسیس، کالباس و فرآورده‌های پروتئینی).
 *
 * Every sample item carries `isSample: true` so the chef can clear demo data
 * in one click without touching custom materials or formulations they added.
 */

import type { GlobalSettings, MaterialItem, Recipe, WorkshopData } from '../types';

/** Default workshop pricing parameters: 20% overhead, 25% profit, Markup mode (direct sales). */
export const DEFAULT_SETTINGS: GlobalSettings = {
  overheadPercent: 20,
  profitPercent: 25,
  pricingMode: 'markup',
};

/** Pre-populated raw ingredients and side production costs demonstrating package-to-unit pricing. */
export const SAMPLE_MATERIALS: MaterialItem[] = [
  {
    id: 'mat_chicken_breast',
    name: 'سینه مرغ پاک‌شده',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 10,
    packagePrice: 2400000,
    isSample: true,
  },
  {
    id: 'mat_beef_lean',
    name: 'گوشت گوساله بدون چربی (مغز ران)',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 5,
    packagePrice: 3400000,
    isSample: true,
  },
  {
    id: 'mat_oil',
    name: 'روغن مایع خوراکی',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 5,
    packagePrice: 450000,
    isSample: true,
  },
  {
    id: 'mat_ice',
    name: 'یخ پودری بهداشتی',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 10,
    packagePrice: 40000,
    isSample: true,
  },
  {
    id: 'mat_salt',
    name: 'نمک تصفیه‌شده',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 5,
    packagePrice: 75000,
    isSample: true,
  },
  {
    id: 'mat_spice_mix',
    name: 'ادویه مخصوص کالباس و سوسیس',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 2,
    packagePrice: 1700000,
    isSample: true,
  },
  {
    id: 'mat_garlic',
    name: 'سیر تازه پاک‌شده',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 1,
    packagePrice: 180000,
    isSample: true,
  },
  {
    id: 'mat_starch',
    name: 'نشاسته و آرد اصلاح‌شده',
    category: 'raw_material',
    unit: 'kg',
    packageSize: 5,
    packagePrice: 350000,
    isSample: true,
  },
  {
    id: 'mat_pistachio',
    name: 'مغز پسته خام',
    category: 'raw_material',
    unit: 'g',
    packageSize: 1000,
    packagePrice: 1200000,
    isSample: true,
  },
  {
    id: 'mat_casing_kalbas',
    name: 'کاور پلی‌آمید قطر ۶۵ (متری)',
    category: 'production_cost',
    unit: 'm',
    packageSize: 50,
    packagePrice: 600000,
    isSample: true,
  },
  {
    id: 'mat_casing_sausage',
    name: 'کاور کلاژن سوسیس (متری)',
    category: 'production_cost',
    unit: 'm',
    packageSize: 100,
    packagePrice: 850000,
    isSample: true,
  },
  {
    id: 'mat_vacuum_pack',
    name: 'کیسه بسته‌بندی وکیوم و لیبل',
    category: 'production_cost',
    unit: 'count',
    packageSize: 100,
    packagePrice: 450000,
    isSample: true,
  },
  {
    id: 'mat_chef_labor',
    name: 'دستمزد سرآشپز (ساعتی)',
    category: 'production_cost',
    unit: 'hour',
    packageSize: 1,
    packagePrice: 250000,
    isSample: true,
  },
  {
    id: 'mat_worker_labor',
    name: 'دستمزد نیروی کار کارگاه (ساعتی)',
    category: 'production_cost',
    unit: 'hour',
    packageSize: 1,
    packagePrice: 120000,
    isSample: true,
  },
];

/** Two complete starter formulations ready to test batch scaling on first launch. */
export const SAMPLE_RECIPES: Recipe[] = [
  {
    id: 'rec_chicken_kalbas_70',
    name: 'کالباس مرغ ۷۰ درصد ویژه',
    baseYieldKg: 10,
    ingredients: [
      { id: 'li_1', materialId: 'mat_chicken_breast', quantity: 7 },
      { id: 'li_2', materialId: 'mat_oil', quantity: 0.8 },
      { id: 'li_3', materialId: 'mat_ice', quantity: 1.3 },
      { id: 'li_4', materialId: 'mat_salt', quantity: 0.18 },
      { id: 'li_5', materialId: 'mat_spice_mix', quantity: 0.16 },
      { id: 'li_6', materialId: 'mat_garlic', quantity: 0.12 },
      { id: 'li_7', materialId: 'mat_starch', quantity: 0.44 },
      { id: 'li_8', materialId: 'mat_pistachio', quantity: 120 },
    ],
    additionalCosts: [
      { id: 'ac_1', materialId: 'mat_casing_kalbas', quantity: 5.5 },
      { id: 'ac_2', materialId: 'mat_vacuum_pack', quantity: 10 },
      { id: 'ac_3', materialId: 'mat_chef_labor', quantity: 1.5 },
      { id: 'ac_4', materialId: 'mat_worker_labor', quantity: 2 },
    ],
    overrideMargins: false,
    updatedAt: new Date().toISOString(),
    isSample: true,
  },
  {
    id: 'rec_german_sausage',
    name: 'سوسیس آلمانی خانگی (مخلوط گوشت و مرغ)',
    baseYieldKg: 20,
    ingredients: [
      { id: 'li_21', materialId: 'mat_beef_lean', quantity: 8 },
      { id: 'li_22', materialId: 'mat_chicken_breast', quantity: 6 },
      { id: 'li_23', materialId: 'mat_oil', quantity: 1.6 },
      { id: 'li_24', materialId: 'mat_ice', quantity: 2.8 },
      { id: 'li_25', materialId: 'mat_salt', quantity: 0.36 },
      { id: 'li_26', materialId: 'mat_spice_mix', quantity: 0.34 },
      { id: 'li_27', materialId: 'mat_garlic', quantity: 0.25 },
      { id: 'li_28', materialId: 'mat_starch', quantity: 0.65 },
    ],
    additionalCosts: [
      { id: 'ac_21', materialId: 'mat_casing_sausage', quantity: 28 },
      { id: 'ac_22', materialId: 'mat_vacuum_pack', quantity: 20 },
      { id: 'ac_23', materialId: 'mat_chef_labor', quantity: 2 },
      { id: 'ac_24', materialId: 'mat_worker_labor', quantity: 3.5 },
    ],
    overrideMargins: false,
    updatedAt: new Date().toISOString(),
    isSample: true,
  },
];

/** Returns a deep-cloned initial WorkshopData payload (schema version 2). */
export function createInitialWorkshopData(): WorkshopData {
  return {
    version: 2,
    materials: SAMPLE_MATERIALS.map((item) => ({ ...item })),
    recipes: SAMPLE_RECIPES.map((recipe) => ({
      ...recipe,
      ingredients: recipe.ingredients.map((i) => ({ ...i })),
      additionalCosts: recipe.additionalCosts.map((c) => ({ ...c })),
    })),
    settings: { ...DEFAULT_SETTINGS },
  };
}
