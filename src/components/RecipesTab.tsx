/**
 * @file Recipes management & interactive formulation editor tab (`RecipesTab`).
 *
 * Operates in two views:
 * 1. **Catalog List** — searchable table of all recipes showing live cost/kg,
 *    sell price/kg, and actions to open in Calculator, duplicate, edit, or delete.
 * 2. **Draft Editor** — structured form with Section A (raw materials),
 *    Section B (additional production/labor/packaging costs), optional per-recipe
 *    overhead & profit overrides, and a live bottom pricing preview bar.
 *
 * Column 2 uses a compact 2-line wrapping display overlay paired with a transparent
 * native `<select>` so long Persian material names remain readable on mobile without
 * blowing out table width.
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  ClipboardList,
  Copy,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  GlobalSettings,
  MaterialItem,
  Recipe,
  RecipeLineItem,
} from '../types';
import {
  buildMaterialsMap,
  calculateProduction,
  getMaterialUnitPrice,
} from '../utils/calculations';
import {
  createId,
  formatPercent,
  formatPersianNumber,
  formatToman,
  UNIT_LABELS,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { NumericInput } from './NumericInput';

interface RecipesTabProps {
  recipes: Recipe[];
  materials: MaterialItem[];
  settings: GlobalSettings;
  /** When `true`, immediately opens a blank draft recipe (used by Calculator empty-state CTA). */
  startInNewMode?: boolean;
  onConsumeStartNewMode?: () => void;
  onSaveRecipe: (recipe: Recipe, isNew: boolean) => void;
  onDuplicateRecipe: (recipe: Recipe) => void;
  onDeleteRecipe: (id: string) => void;
  onOpenInCalculator: (recipeId: string) => void;
  onGoToMaterials: () => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** Builds a clean 10 kg starter recipe draft seeded with current global margins. */
function createEmptyDraft(settings: GlobalSettings): Recipe {
  return {
    id: createId('rec'),
    name: '',
    baseYieldKg: 10,
    ingredients: [],
    additionalCosts: [],
    overrideMargins: false,
    customOverheadPercent: settings.overheadPercent,
    customProfitPercent: settings.profitPercent,
    updatedAt: new Date().toISOString(),
    isSample: false,
  };
}

export const RecipesTab: React.FC<RecipesTabProps> = ({
  recipes,
  materials,
  settings,
  startInNewMode,
  onConsumeStartNewMode,
  onSaveRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
  onOpenInCalculator,
  onGoToMaterials,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Recipe | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  React.useEffect(() => {
    if (startInNewMode) {
      setEditingRecipe(createEmptyDraft(settings));
      setIsCreatingNew(true);
      setValidationError(null);
      onConsumeStartNewMode?.();
    }
  }, [startInNewMode, settings, onConsumeStartNewMode]);

  const materialsMap = useMemo(() => buildMaterialsMap(materials), [materials]);

  const rawMaterialsList = useMemo(
    () => materials.filter((m) => m.category === 'raw_material'),
    [materials]
  );

  const productionCostsList = useMemo(
    () => materials.filter((m) => m.category === 'production_cost'),
    [materials]
  );

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter((r) => r.name.toLowerCase().includes(q));
  }, [recipes, searchQuery]);

  const liveDraftCalculation = useMemo(() => {
    if (!editingRecipe) return null;
    return calculateProduction(
      editingRecipe,
      editingRecipe.baseYieldKg > 0 ? editingRecipe.baseYieldKg : 1,
      materialsMap,
      settings
    );
  }, [editingRecipe, materialsMap, settings]);

  const handleStartNew = () => {
    setEditingRecipe(createEmptyDraft(settings));
    setIsCreatingNew(true);
    setValidationError(null);
  };

  const handleStartEdit = (recipe: Recipe) => {
    setEditingRecipe({
      ...recipe,
      ingredients: recipe.ingredients.map((i) => ({ ...i })),
      additionalCosts: recipe.additionalCosts.map((c) => ({ ...c })),
      customOverheadPercent:
        recipe.customOverheadPercent ?? settings.overheadPercent,
      customProfitPercent:
        recipe.customProfitPercent ?? settings.profitPercent,
    });
    setIsCreatingNew(false);
    setValidationError(null);
  };

  const handleCancelEdit = () => {
    setEditingRecipe(null);
    setIsCreatingNew(false);
    setValidationError(null);
  };

  const handleAddLine = (section: 'ingredients' | 'additionalCosts') => {
    if (!editingRecipe) return;
    const preferredPool =
      section === 'ingredients'
        ? rawMaterialsList.length > 0
          ? rawMaterialsList
          : materials
        : productionCostsList.length > 0
          ? productionCostsList
          : materials;

    if (preferredPool.length === 0) {
      onNotify(
        'ابتدا حداقل یک ماده اولیه یا هزینه در تب «مواد اولیه» ثبت کنید.',
        'warning'
      );
      return;
    }

    const existingIds = new Set(editingRecipe[section].map((l) => l.materialId));
    const nextMaterial =
      preferredPool.find((m) => !existingIds.has(m.id)) || preferredPool[0];

    const newLine: RecipeLineItem = {
      id: createId(section === 'ingredients' ? 'ing' : 'cost'),
      materialId: nextMaterial.id,
      quantity: 1,
    };

    setEditingRecipe({
      ...editingRecipe,
      [section]: [...editingRecipe[section], newLine],
    });
  };

  const handleUpdateLine = (
    section: 'ingredients' | 'additionalCosts',
    lineId: string,
    patch: Partial<RecipeLineItem>
  ) => {
    if (!editingRecipe) return;
    setEditingRecipe({
      ...editingRecipe,
      [section]: editingRecipe[section].map((item) =>
        item.id === lineId ? { ...item, ...patch } : item
      ),
    });
  };

  const handleRemoveLine = (
    section: 'ingredients' | 'additionalCosts',
    lineId: string
  ) => {
    if (!editingRecipe) return;
    setEditingRecipe({
      ...editingRecipe,
      [section]: editingRecipe[section].filter((item) => item.id !== lineId),
    });
  };

  const handleSubmitSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecipe) return;

    const trimmedName = editingRecipe.name.trim();
    if (!trimmedName) {
      setValidationError('وارد کردن نام محصول / دستور پخت الزامی است.');
      return;
    }
    if (!Number.isFinite(editingRecipe.baseYieldKg) || editingRecipe.baseYieldKg <= 0) {
      setValidationError('خروجی محصول به کیلوگرم باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    if (
      editingRecipe.overrideMargins &&
      settings.pricingMode === 'margin' &&
      (editingRecipe.customProfitPercent ?? 0) >= 100
    ) {
      setValidationError(
        'در حالت حاشیه سود (Margin)، درصد سود باید کمتر از ۱۰۰ درصد باشد.'
      );
      return;
    }

    const sanitized: Recipe = {
      ...editingRecipe,
      name: trimmedName,
      updatedAt: new Date().toISOString(),
      isSample: false,
    };

    onSaveRecipe(sanitized, isCreatingNew);
    setEditingRecipe(null);
    setIsCreatingNew(false);
    setValidationError(null);
  };

  // ===================== RECIPE EDITOR VIEW =====================
  if (editingRecipe && liveDraftCalculation) {
    const renderMaterialOptions = (preferCategory: 'raw_material' | 'production_cost') => {
      const primary = materials.filter((m) => m.category === preferCategory);
      const secondary = materials.filter((m) => m.category !== preferCategory);
      return (
        <>
          {primary.length > 0 && (
            <optgroup
              label={
                preferCategory === 'raw_material'
                  ? 'مواد اولیه'
                  : 'بسته‌بندی، کاور و دستمزد'
              }
            >
              {primary.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({UNIT_LABELS[m.unit]})
                </option>
              ))}
            </optgroup>
          )}
          {secondary.length > 0 && (
            <optgroup
              label={
                preferCategory === 'raw_material'
                  ? 'سایر (بسته‌بندی و دستمزد)'
                  : 'سایر (مواد اولیه)'
              }
            >
              {secondary.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({UNIT_LABELS[m.unit]})
                </option>
              ))}
            </optgroup>
          )}
        </>
      );
    };

    return (
      <form onSubmit={handleSubmitSave} className="space-y-6 pb-8">
        {/* Top Editor Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به لیست</span>
            </button>
            <h2 className="text-lg font-semibold text-slate-900">
              {isCreatingNew ? 'ساخت دستور پخت جدید' : `ویرایش دستور: ${editingRecipe.name}`}
            </h2>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>ذخیره دستور پخت</span>
          </button>
        </div>

        {validationError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {validationError}
          </div>
        )}

        {/* Recipe Identity & Mandatory Base Yield */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-8">
              <label
                htmlFor="recipe-name-input"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                نام محصول / دستور پخت <span className="text-red-600">*</span>
              </label>
              <input
                id="recipe-name-input"
                type="text"
                required
                value={editingRecipe.name}
                onChange={(e) => {
                  setEditingRecipe({ ...editingRecipe, name: e.target.value });
                  if (validationError) setValidationError(null);
                }}
                placeholder="مثلاً: کالباس مرغ ۷۰ درصد ویژه یا سوسیس هات‌داگ"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="recipe-base-yield"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                خروجی محصول به کیلوگرم <span className="text-red-600">*</span>
              </label>
              <NumericInput
                id="recipe-base-yield"
                value={editingRecipe.baseYieldKg}
                onChange={(val) => {
                  setEditingRecipe({ ...editingRecipe, baseYieldKg: val });
                  if (validationError) setValidationError(null);
                }}
                allowDecimal={true}
                maxDecimals={3}
                min={0}
                suffix="کیلوگرم"
                placeholder="مثلاً ۱۰ یا ۴۰۰"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3.5 pl-16 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                وزن نهایی محصولی که از مقادیر زیر به دست می‌آید.
              </p>
            </div>
          </div>
        </section>

        {/* Section A: Raw Ingredients Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                بخش الف — مواد اولیه
              </h3>
              <p className="text-xs text-slate-500">
                مقادیر مصرفی برای تولید {formatPersianNumber(editingRecipe.baseYieldKg, 2)} کیلوگرم محصول
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAddLine('ingredients')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن ماده اولیه</span>
            </button>
          </div>

          {materials.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-600">
              بانک مواد اولیه خالی است.{' '}
              <button
                type="button"
                onClick={onGoToMaterials}
                className="font-semibold text-emerald-700 underline"
              >
                ابتدا مواد اولیه را تعریف کنید
              </button>
            </div>
          ) : editingRecipe.ingredients.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              هنوز ماده اولیه‌ای اضافه نشده است. روی دکمه «افزودن ماده اولیه» بزنید.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="w-9 px-2 py-2.5 text-center">ردیف</th>
                    <th className="w-[132px] max-w-[148px] sm:w-[175px] sm:max-w-[190px] px-2 py-2.5">
                      نام ماده اولیه
                    </th>
                    <th className="w-28 px-2 py-2.5 text-left whitespace-nowrap">
                      قیمت واحد
                    </th>
                    <th className="w-32 px-2 py-2.5 text-left whitespace-nowrap">
                      مقدار مصرفی
                    </th>
                    <th className="w-32 px-2 py-2.5 text-left whitespace-nowrap">
                      جمع ردیف
                    </th>
                    <th className="w-10 px-1.5 py-2.5 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {editingRecipe.ingredients.map((line, idx) => {
                    const mat = materialsMap.get(line.materialId);
                    const unitPrice = mat ? getMaterialUnitPrice(mat) : 0;
                    const rowTotal = unitPrice * line.quantity;
                    return (
                      <tr
                        key={line.id}
                        className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}
                      >
                        <td className="px-2 py-2 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                          {formatPersianNumber(idx + 1, 0)}
                        </td>
                        <td className="w-[132px] max-w-[148px] sm:w-[175px] sm:max-w-[190px] px-2 py-2">
                          <div className="relative">
                            <div className="pointer-events-none flex min-h-[38px] items-center justify-between gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:text-sm font-medium leading-snug text-slate-900 whitespace-normal break-words">
                              <span className={!mat ? 'text-red-600' : ''}>
                                {mat
                                  ? `${mat.name} (${UNIT_LABELS[mat.unit]})`
                                  : 'ماده حذف‌شده — انتخاب مجدد'}
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            </div>
                            <select
                              aria-label="انتخاب ماده اولیه"
                              value={line.materialId}
                              onChange={(e) =>
                                handleUpdateLine('ingredients', line.id, {
                                  materialId: e.target.value,
                                })
                              }
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            >
                              {!mat && (
                                <option value={line.materialId}>
                                  ماده حذف‌شده — انتخاب مجدد
                                </option>
                              )}
                              {renderMaterialOptions('raw_material')}
                            </select>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-left text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {mat ? (
                            <>
                              {formatToman(unitPrice, false)}{' '}
                              <span className="text-slate-400">
                                / {UNIT_LABELS[mat.unit]}
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <NumericInput
                            ariaLabel="مقدار مصرفی"
                            value={line.quantity}
                            onChange={(val) =>
                              handleUpdateLine('ingredients', line.id, {
                                quantity: val,
                              })
                            }
                            allowDecimal={true}
                            maxDecimals={3}
                            min={0}
                            suffix={mat ? UNIT_LABELS[mat.unit] : ''}
                            className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-2.5 pl-14 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2 text-left font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatToman(rowTotal)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine('ingredients', line.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            aria-label="حذف ردیف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50/80">
                  <tr>
                    <td colSpan={4} className="px-4 py-2.5 text-xs font-medium text-slate-600">
                      جمع هزینه مواد اولیه
                    </td>
                    <td className="px-3 py-2.5 text-left text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatToman(liveDraftCalculation.rawMaterialsCost)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {/* Section B: Additional Production Costs Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                بخش ب — هزینه‌های جانبی تولید (اختیاری)
              </h3>
              <p className="text-xs text-slate-500">
                کاور متری، کیسه‌های بسته‌بندی، لیبل، دستمزد سرآشپز و دستمزد نیروی کار
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAddLine('additionalCosts')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن هزینه جانبی</span>
            </button>
          </div>

          {editingRecipe.additionalCosts.length === 0 ? (
            <div className="px-4 py-7 text-center text-xs text-slate-500">
              هزینه جانبی ثبت نشده است. در صورت نیاز به محاسبه کاور، بسته‌بندی یا دستمزد، روی «افزودن هزینه جانبی» بزنید.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="w-9 px-2 py-2.5 text-center">ردیف</th>
                    <th className="w-[132px] max-w-[148px] sm:w-[175px] sm:max-w-[190px] px-2 py-2.5">
                      عنوان هزینه جانبی
                    </th>
                    <th className="w-28 px-2 py-2.5 text-left whitespace-nowrap">
                      قیمت واحد
                    </th>
                    <th className="w-32 px-2 py-2.5 text-left whitespace-nowrap">
                      مقدار / ساعت
                    </th>
                    <th className="w-32 px-2 py-2.5 text-left whitespace-nowrap">
                      جمع ردیف
                    </th>
                    <th className="w-10 px-1.5 py-2.5 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {editingRecipe.additionalCosts.map((line, idx) => {
                    const mat = materialsMap.get(line.materialId);
                    const unitPrice = mat ? getMaterialUnitPrice(mat) : 0;
                    const rowTotal = unitPrice * line.quantity;
                    return (
                      <tr
                        key={line.id}
                        className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}
                      >
                        <td className="px-2 py-2 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                          {formatPersianNumber(idx + 1, 0)}
                        </td>
                        <td className="w-[132px] max-w-[148px] sm:w-[175px] sm:max-w-[190px] px-2 py-2">
                          <div className="relative">
                            <div className="pointer-events-none flex min-h-[38px] items-center justify-between gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:text-sm font-medium leading-snug text-slate-900 whitespace-normal break-words">
                              <span className={!mat ? 'text-red-600' : ''}>
                                {mat
                                  ? `${mat.name} (${UNIT_LABELS[mat.unit]})`
                                  : 'هزینه حذف‌شده — انتخاب مجدد'}
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            </div>
                            <select
                              aria-label="انتخاب هزینه جانبی"
                              value={line.materialId}
                              onChange={(e) =>
                                handleUpdateLine('additionalCosts', line.id, {
                                  materialId: e.target.value,
                                })
                              }
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            >
                              {!mat && (
                                <option value={line.materialId}>
                                  هزینه حذف‌شده — انتخاب مجدد
                                </option>
                              )}
                              {renderMaterialOptions('production_cost')}
                            </select>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-left text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {mat ? (
                            <>
                              {formatToman(unitPrice, false)}{' '}
                              <span className="text-slate-400">
                                / {UNIT_LABELS[mat.unit]}
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <NumericInput
                            ariaLabel="مقدار هزینه جانبی"
                            value={line.quantity}
                            onChange={(val) =>
                              handleUpdateLine('additionalCosts', line.id, {
                                quantity: val,
                              })
                            }
                            allowDecimal={true}
                            maxDecimals={3}
                            min={0}
                            suffix={mat ? UNIT_LABELS[mat.unit] : ''}
                            className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-2.5 pl-14 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2 text-left font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatToman(rowTotal)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine('additionalCosts', line.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            aria-label="حذف ردیف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50/80">
                  <tr>
                    <td colSpan={4} className="px-4 py-2.5 text-xs font-medium text-slate-600">
                      جمع هزینه‌های جانبی تولید
                    </td>
                    <td className="px-3 py-2.5 text-left text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatToman(liveDraftCalculation.additionalCostsTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {/* Section C: Pricing & Margins Override */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                بخش ج — درصد سربار و سود محصول
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                مقادیر پیش‌فرض تنظیمات کلی: سربار{' '}
                <strong>{formatPercent(settings.overheadPercent)}</strong> · سود{' '}
                <strong>{formatPercent(settings.profitPercent)}</strong>
              </p>
            </div>
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 select-none">
              <input
                type="checkbox"
                checked={editingRecipe.overrideMargins}
                onChange={(e) =>
                  setEditingRecipe({
                    ...editingRecipe,
                    overrideMargins: e.target.checked,
                    customOverheadPercent:
                      editingRecipe.customOverheadPercent ?? settings.overheadPercent,
                    customProfitPercent:
                      editingRecipe.customProfitPercent ?? settings.profitPercent,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span className="text-xs font-medium text-slate-700">
                تغییر درصد سربار و سود فقط برای این دستور
              </span>
            </label>
          </div>

          {editingRecipe.overrideMargins && (
            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="custom-overhead"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  درصد سربار و استهلاک اختصاصی
                </label>
                <NumericInput
                  id="custom-overhead"
                  value={editingRecipe.customOverheadPercent ?? settings.overheadPercent}
                  onChange={(val) =>
                    setEditingRecipe({ ...editingRecipe, customOverheadPercent: val })
                  }
                  allowDecimal={true}
                  maxDecimals={1}
                  min={0}
                  max={300}
                  suffix="درصد"
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-14 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="custom-profit"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  درصد سود اختصاصی محصول
                </label>
                <NumericInput
                  id="custom-profit"
                  value={editingRecipe.customProfitPercent ?? settings.profitPercent}
                  onChange={(val) =>
                    setEditingRecipe({ ...editingRecipe, customProfitPercent: val })
                  }
                  allowDecimal={true}
                  maxDecimals={1}
                  min={0}
                  max={settings.pricingMode === 'margin' ? 95 : 500}
                  suffix="درصد"
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-14 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          )}
        </section>

        {/* Live Summary Footer while editing */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div>
              <div className="text-xs text-slate-500">
                بهای تمام‌شده کل ({formatPersianNumber(editingRecipe.baseYieldKg, 2)} کیلو)
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatToman(liveDraftCalculation.totalBatchCost)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">بهای تمام‌شده هر کیلوگرم</div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatToman(liveDraftCalculation.costPerKg)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                سود هر کیلو ({formatPercent(liveDraftCalculation.profitPercent)})
              </div>
              <div className="mt-1 text-base font-bold text-emerald-700 tabular-nums">
                {formatToman(liveDraftCalculation.profitPerKg)}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-emerald-800">
                قیمت نهایی فروش هر کیلوگرم
              </div>
              <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {formatToman(liveDraftCalculation.sellingPricePerKg)}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <Save className="h-4 w-4" />
              <span>ذخیره دستور پخت</span>
            </button>
          </div>
        </section>
      </form>
    );
  }

  // ===================== RECIPES LIST VIEW =====================
  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در نام دستور پخت‌ها..."
            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
          />
        </div>

        <button
          type="button"
          onClick={handleStartNew}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>دستور پخت جدید</span>
        </button>
      </section>

      {/* Saved Recipes Ledger */}
      {recipes.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            لیست دستور پخت‌ها خالی است
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            فرمولاسیون محصولات پروتئینی خود را تعریف کنید تا قیمت تمام‌شده و مقیاس‌دهی تولید به‌صورت خودکار محاسبه شود.
          </p>
          <button
            type="button"
            onClick={handleStartNew}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>ساخت دستور پخت جدید</span>
          </button>
        </section>
      ) : filteredRecipes.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
          دستور پختی مطابق با «{searchQuery}» پیدا نشد.
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-right text-sm">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="w-9 px-2 py-3 text-center">ردیف</th>
                  <th className="w-[135px] max-w-[150px] sm:w-[180px] sm:max-w-[195px] px-2.5 py-3">
                    نام محصول / دستور پخت
                  </th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">
                    خروجی پایه
                  </th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">
                    بهای تمام‌شده هر کیلو
                  </th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">
                    قیمت فروش هر کیلو
                  </th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">
                    سود هر کیلو
                  </th>
                  <th className="px-2.5 py-3 text-center whitespace-nowrap">
                    عملیات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecipes.map((recipe, idx) => {
                  const calc = calculateProduction(
                    recipe,
                    recipe.baseYieldKg,
                    materialsMap,
                    settings
                  );
                  return (
                    <tr
                      key={recipe.id}
                      className={`transition-colors hover:bg-emerald-50/35 ${
                        idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="px-2 py-3 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                        {formatPersianNumber(idx + 1, 0)}
                      </td>
                      <td className="w-[135px] max-w-[150px] sm:w-[180px] sm:max-w-[195px] px-2.5 py-3 text-xs sm:text-sm whitespace-normal break-words leading-snug">
                        <div className="font-semibold text-slate-900">
                          {recipe.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {formatPersianNumber(recipe.ingredients.length, 0)} ماده اولیه
                          {' · '}
                          {formatPersianNumber(recipe.additionalCosts.length, 0)} هزینه جانبی
                          {recipe.overrideMargins && (
                            <>
                              {' · '}
                              <span className="text-amber-700">
                                سربار {formatPercent(calc.overheadPercent)} / سود{' '}
                                {formatPercent(calc.profitPercent)} اختصاصی
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-left font-medium text-slate-800 tabular-nums whitespace-nowrap">
                        {formatPersianNumber(recipe.baseYieldKg, 2)} کیلوگرم
                      </td>
                      <td className="px-4 py-3 text-left font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatToman(calc.costPerKg)}
                      </td>
                      <td className="px-4 py-3 text-left font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatToman(calc.sellingPricePerKg)}
                      </td>
                      <td className="px-4 py-3 text-left text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatToman(calc.profitPerKg)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenInCalculator(recipe.id)}
                            title="باز کردن در ماشین‌حساب تولید"
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <Calculator className="h-3.5 w-3.5" />
                            <span>تولید</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(recipe)}
                            title="ویرایش دستور پخت"
                            aria-label={`ویرایش ${recipe.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateRecipe(recipe)}
                            title="کپی گرفتن از دستور پخت"
                            aria-label={`کپی ${recipe.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(recipe)}
                            title="حذف دستور پخت"
                            aria-label={`حذف ${recipe.name}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف دستور پخت"
        description={
          deleteTarget
            ? `آیا از حذف دائمی دستور پخت «${deleteTarget.name}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : ''
        }
        confirmLabel="حذف دستور پخت"
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteRecipe(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
