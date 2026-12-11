/**
 * @file Primary daily workshop tab: Production Calculator & Prep Sheet (`ProductionCalculator`).
 *
 * Lets the operator choose a saved recipe, enter a target production yield in kg,
 * inspect 4 real-time financial KPI cards (final sell price/kg, total cost/kg,
 * total batch cost, net profit), and switch between two output modes:
 * - `'full'` — financial sheet showing scaled weights + Toman prices.
 * - `'staff'` — kitchen prep sheet hiding all monetary values for workshop staff.
 *
 * Supports 1-click plain-text clipboard copy (with DOM fallback), print layout,
 * and UTF-8 BOM CSV export. Column 2 (item name) is intentionally compact with
 * 2-line wrapping so prices and scaled quantities stay legible on narrow phones.
 */

import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Plus,
  Printer,
  Scale,
} from 'lucide-react';
import type {
  GlobalSettings,
  MaterialItem,
  PrepSheetMode,
  Recipe,
} from '../types';
import { buildMaterialsMap, calculateProduction } from '../utils/calculations';
import { buildPrepListText, exportProductionCsv } from '../utils/export';
import {
  formatPercent,
  formatPersianDate,
  formatPersianNumber,
  formatScaledQuantity,
  formatToman,
  UNIT_LABELS,
} from '../utils/format';
import { NumericInput } from './NumericInput';

interface ProductionCalculatorProps {
  recipes: Recipe[];
  materials: MaterialItem[];
  settings: GlobalSettings;
  selectedRecipeId: string;
  onSelectRecipe: (id: string) => void;
  targetYieldKg: number;
  onChangeTargetYield: (kg: number) => void;
  /** Opens the Recipes tab directly in "Create New Recipe" draft mode. */
  onCreateRecipeShortcut: () => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const ProductionCalculator: React.FC<ProductionCalculatorProps> = ({
  recipes,
  materials,
  settings,
  selectedRecipeId,
  onSelectRecipe,
  targetYieldKg,
  onChangeTargetYield,
  onCreateRecipeShortcut,
  onNotify,
}) => {
  // Toggle between full financial breakdown ('full') and price-hidden kitchen prep ('staff')
  const [sheetMode, setSheetMode] = useState<PrepSheetMode>('full');
  const [copiedRecently, setCopiedRecently] = useState(false);

  const materialsMap = useMemo(() => buildMaterialsMap(materials), [materials]);

  // Fall back safely to the first available recipe if the previously selected ID was deleted
  const activeRecipe = useMemo(() => {
    if (recipes.length === 0) return null;
    return recipes.find((r) => r.id === selectedRecipeId) || recipes[0];
  }, [recipes, selectedRecipeId]);

  const calculation = useMemo(() => {
    if (!activeRecipe) return null;
    return calculateProduction(activeRecipe, targetYieldKg, materialsMap, settings);
  }, [activeRecipe, targetYieldKg, materialsMap, settings]);

  // Copy formatted Persian prep sheet to clipboard with legacy textarea fallback for iframes
  const handleCopyPrepList = async () => {
    if (!calculation) return;
    const text = buildPrepListText(calculation, sheetMode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRecently(true);
      onNotify(
        sheetMode === 'staff'
          ? 'لیست آماده‌سازی کارگاه (بدون قیمت) در حافظه کپی شد.'
          : 'برگه کامل بهای تولید (با قیمت) در حافظه کپی شد.',
        'success'
      );
      setTimeout(() => setCopiedRecently(false), 2200);
    } catch {
      // Fallback copy method for restricted clipboard environments
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedRecently(true);
      onNotify('لیست آماده‌سازی در حافظه کپی شد.', 'success');
      setTimeout(() => setCopiedRecently(false), 2200);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportCsv = () => {
    if (!calculation) return;
    exportProductionCsv(calculation, sheetMode);
    onNotify('فایل اکسل (CSV) با پشتیبانی کامل فارسی دانلود شد.', 'success');
  };

  if (!activeRecipe || !calculation) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <Scale className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-900">
          هنوز دستور پختی ثبت نشده است
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          برای محاسبه مقادیر تولید، بهای تمام‌شده هر کیلوگرم و قیمت نهایی فروش، ابتدا اولین فرمولاسیون محصول خود را بسازید.
        </p>
        <button
          type="button"
          onClick={onCreateRecipeShortcut}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span>ساخت اولین دستور پخت</span>
        </button>
      </section>
    );
  }

  const showFinancials = sheetMode === 'full';
  const presetWeights = Array.from(
    new Set([1, 2, 5, activeRecipe.baseYieldKg, activeRecipe.baseYieldKg * 2])
  )
    .filter((w) => w > 0)
    .sort((a, b) => a - b)
    .slice(0, 5);

  let runningRowNumber = 0;

  return (
    <div className="space-y-6">
      {/* Print-only formal workshop ledger header */}
      <div className="print-only hidden border-b-2 border-slate-900 pb-3 mb-4">
        <div className="flex items-baseline justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              نوشین‌پز —{' '}
              {showFinancials ? 'برگه کامل بهای تولید' : 'برگه آماده‌سازی کارگاه'}
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              محصول: <strong>{calculation.recipeName}</strong> · مقدار تولید هدف:{' '}
              <strong className="tabular-nums">
                {formatPersianNumber(calculation.targetYieldKg, 3)} کیلوگرم
              </strong>
            </p>
          </div>
          <div className="text-left text-xs text-slate-600 tabular-nums">
            تاریخ چاپ: {formatPersianDate(new Date().toISOString())}
          </div>
        </div>
      </div>

      {/* Top Control Bar */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          {/* Recipe selector */}
          <div className="lg:col-span-5">
            <label
              htmlFor="calc-recipe-select"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              انتخاب محصول / دستور پخت
            </label>
            <select
              id="calc-recipe-select"
              value={activeRecipe.id}
              onChange={(e) => onSelectRecipe(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            >
              {recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>
                  {recipe.name} (خروجی پایه: {formatPersianNumber(recipe.baseYieldKg, 2)} کیلوگرم)
                </option>
              ))}
            </select>
          </div>

          {/* Target batch quantity */}
          <div className="lg:col-span-4">
            <label
              htmlFor="calc-target-yield"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              مقدار تولید هدف (کیلوگرم)
            </label>
            <NumericInput
              id="calc-target-yield"
              value={targetYieldKg}
              onChange={onChangeTargetYield}
              allowDecimal={true}
              maxDecimals={3}
              min={0}
              suffix="کیلوگرم"
              placeholder="مثلاً ۱٫۲"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3.5 pl-16 text-base font-semibold text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          {/* Quick batch presets */}
          <div className="lg:col-span-3">
            <span className="mb-1.5 block text-xs font-medium text-slate-500">
              انتخاب سریع وزن تولید
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {presetWeights.map((weight) => {
                const isActive = Math.abs(targetYieldKg - weight) < 0.0001;
                return (
                  <button
                    key={weight}
                    type="button"
                    onClick={() => onChangeTargetYield(weight)}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {formatPersianNumber(weight, 2)} کیلو
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Clean metadata & action bar */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
          {/* Unboxed metadata text with dot separators */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>
              خروجی پایه دستور:{' '}
              <strong className="font-semibold text-slate-700">
                {formatPersianNumber(calculation.baseYieldKg, 2)} کیلوگرم
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              ضریب مقیاس:{' '}
              <strong className="font-semibold text-slate-700">
                {formatPersianNumber(calculation.scaleFactor, 3)} برابر
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              سربار: <strong className="font-semibold text-slate-700">{formatPercent(calculation.overheadPercent)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              سود: <strong className="font-semibold text-slate-700">{formatPercent(calculation.profitPercent)}</strong>
            </span>
          </div>

          {/* Switchable mode + export actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Mode Switch */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label="حالت نمایش برگه تولید"
            >
              <button
                type="button"
                onClick={() => setSheetMode('full')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sheetMode === 'full'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>برگه مالی (با قیمت)</span>
              </button>
              <button
                type="button"
                onClick={() => setSheetMode('staff')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sheetMode === 'staff'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
                <span>برگه کارگاه (بدون قیمت)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyPrepList}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              {copiedRecently ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : (
                <Copy className="h-4 w-4 shrink-0" />
              )}
              <span>{copiedRecently ? 'کپی شد' : 'کپی لیست آماده‌سازی'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>چاپ برگه</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span>اکسل CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Scaled Production Spreadsheet Table */}
      <section className="print-card overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              جدول مقادیر و هزینه‌های تولید — {calculation.recipeName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              محاسبه‌شده برای تولید{' '}
              <strong className="font-semibold text-slate-800">
                {formatPersianNumber(calculation.targetYieldKg, 3)} کیلوگرم
              </strong>{' '}
              محصول نهایی
              {!showFinancials && ' · حالت پرسنل کارگاه (قیمت‌ها مخفی شده است)'}
            </p>
          </div>
          {calculation.targetYieldKg <= 0 && (
            <span className="text-xs font-medium text-amber-700">
              مقدار تولید هدف را بزرگ‌تر از صفر وارد کنید.
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[330px] sm:min-w-[460px] border-collapse text-right text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
              <tr>
                <th className="w-9 px-2 py-3 text-center">ردیف</th>
                <th className="w-[118px] max-w-[132px] sm:w-[165px] sm:max-w-[180px] px-2 sm:px-3 py-3">
                  نام ماده اولیه / آیتم
                </th>
                {showFinancials && (
                  <th className="px-2.5 sm:px-3 py-3 text-left whitespace-nowrap">
                    قیمت واحد
                  </th>
                )}
                <th className="px-2.5 sm:px-3 py-3 text-left whitespace-nowrap">
                  مقدار مورد نیاز
                </th>
                {showFinancials && (
                  <th className="px-2.5 sm:px-3 py-3 text-left whitespace-nowrap">
                    قیمت کل آیتم
                  </th>
                )}
                {!showFinancials && (
                  <th className="w-20 px-2.5 sm:px-3 py-3 text-center whitespace-nowrap">
                    تایید توزین
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Section A: Raw Ingredients */}
              <tr className="bg-slate-50/90">
                <td
                  colSpan={showFinancials ? 5 : 4}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  بخش الف — مواد اولیه ({formatPersianNumber(calculation.ingredientRows.length, 0)} قلم)
                </td>
              </tr>

              {calculation.ingredientRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 5 : 4}
                    className="px-4 py-6 text-center text-xs text-slate-500"
                  >
                    ماده اولیه‌ای برای این دستور پخت ثبت نشده است.
                  </td>
                </tr>
              ) : (
                calculation.ingredientRows.map((row, index) => {
                  runningRowNumber += 1;
                  const qty = formatScaledQuantity(row.requiredAmount, row.unit);
                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-emerald-50/35 ${
                        index % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="px-2 py-2.5 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                        {formatPersianNumber(runningRowNumber, 0)}
                      </td>
                      <td className="w-[118px] max-w-[132px] sm:w-[165px] sm:max-w-[180px] px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-900 whitespace-normal break-words leading-snug">
                        <span className={row.isMissingMaterial ? 'text-red-600' : ''}>
                          {row.name}
                        </span>
                      </td>
                      {showFinancials && (
                        <td className="px-2.5 sm:px-3 py-2.5 text-left text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatToman(row.unitPrice, false)}{' '}
                          <span className="text-slate-400">
                            / {UNIT_LABELS[row.unit]}
                          </span>
                        </td>
                      )}
                      <td className="px-2.5 sm:px-3 py-2.5 text-left tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {qty.primary}
                        </div>
                        {qty.secondary && (
                          <div className="text-[11px] text-slate-500">
                            ({qty.secondary})
                          </div>
                        )}
                      </td>
                      {showFinancials && (
                        <td className="px-2.5 sm:px-3 py-2.5 text-left font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatToman(row.totalCost)}
                        </td>
                      )}
                      {!showFinancials && (
                        <td className="px-2.5 sm:px-3 py-2.5 text-center">
                          <span
                            className="inline-block h-4 w-4 rounded border border-slate-400 align-middle"
                            aria-hidden="true"
                          />
                        </td>
                      )}
                    </tr>
                  );
                })
              )}

              {showFinancials && calculation.ingredientRows.length > 0 && (
                <tr className="border-t border-slate-200 bg-slate-50/80 font-medium text-slate-800">
                  <td colSpan={4} className="px-4 py-2.5 text-xs text-slate-600">
                    جمع هزینه مواد اولیه
                  </td>
                  <td className="px-4 py-2.5 text-left text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatToman(calculation.rawMaterialsCost)}
                  </td>
                </tr>
              )}

              {/* Section B: Additional Production Costs */}
              {calculation.additionalCostRows.length > 0 && (
                <>
                  <tr className="border-t border-slate-200 bg-slate-50/90">
                    <td
                      colSpan={showFinancials ? 5 : 4}
                      className="px-4 py-2 text-xs font-semibold text-slate-600"
                    >
                      بخش ب — {showFinancials ? 'هزینه‌های جانبی تولید (کاور، بسته‌بندی و دستمزد)' : 'بسته‌بندی، کاور و ملزومات'} ({formatPersianNumber(calculation.additionalCostRows.length, 0)} قلم)
                    </td>
                  </tr>

                  {calculation.additionalCostRows.map((row, index) => {
                    runningRowNumber += 1;
                    const qty = formatScaledQuantity(row.requiredAmount, row.unit);
                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors hover:bg-emerald-50/35 ${
                          index % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                        }`}
                      >
                        <td className="px-2 py-2.5 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                          {formatPersianNumber(runningRowNumber, 0)}
                        </td>
                        <td className="w-[118px] max-w-[132px] sm:w-[165px] sm:max-w-[180px] px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-900 whitespace-normal break-words leading-snug">
                          <span className={row.isMissingMaterial ? 'text-red-600' : ''}>
                            {row.name}
                          </span>
                        </td>
                        {showFinancials && (
                          <td className="px-2.5 sm:px-3 py-2.5 text-left text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatToman(row.unitPrice, false)}{' '}
                            <span className="text-slate-400">
                              / {UNIT_LABELS[row.unit]}
                            </span>
                          </td>
                        )}
                        <td className="px-2.5 sm:px-3 py-2.5 text-left tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {qty.primary}
                          </div>
                          {qty.secondary && (
                            <div className="text-[11px] text-slate-500">
                              ({qty.secondary})
                            </div>
                          )}
                        </td>
                        {showFinancials && (
                          <td className="px-2.5 sm:px-3 py-2.5 text-left font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatToman(row.totalCost)}
                          </td>
                        )}
                        {!showFinancials && (
                          <td className="px-2.5 sm:px-3 py-2.5 text-center">
                            <span
                              className="inline-block h-4 w-4 rounded border border-slate-400 align-middle"
                              aria-hidden="true"
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {showFinancials && (
                    <tr className="border-t border-slate-200 bg-slate-50/80 font-medium text-slate-800">
                      <td colSpan={4} className="px-4 py-2.5 text-xs text-slate-600">
                        جمع هزینه‌های جانبی تولید
                      </td>
                      <td className="px-4 py-2.5 text-left text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatToman(calculation.additionalCostsTotal)}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Financial Summary Ledger Card */}
      {showFinancials ? (
        <section className="print-card overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
            <h3 className="text-base font-semibold text-slate-900">
              خلاصه مالی و قیمت‌گذاری تولید
            </h3>
            <span className="text-xs text-slate-500">
              فرمول قیمت فروش:{' '}
              {calculation.pricingMode === 'margin'
                ? 'حاشیه سود (Margin)'
                : 'سود روی بهای تمام‌شده (Markup)'}
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-y-0 lg:divide-x lg:divide-x-reverse">
            {/* Column 1: Batch Totals */}
            <div className="divide-y divide-slate-100 px-4 py-2 sm:px-6">
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-sm text-slate-600">
                  کل هزینه‌های مستقیم (مواد اولیه و جانبی)
                </span>
                <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatToman(calculation.directCost)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-sm text-slate-600">
                  هزینه سربار و استهلاک تجهیزات ({formatPercent(calculation.overheadPercent)})
                </span>
                <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatToman(calculation.overheadCost)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3.5">
                <span className="text-sm font-semibold text-slate-900">
                  بهای تمام‌شده کل تولید ({formatPersianNumber(calculation.targetYieldKg, 2)} کیلو)
                </span>
                <span className="text-base font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatToman(calculation.totalBatchCost)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3.5">
                <span className="text-sm font-medium text-emerald-800">
                  سود کل این تولید
                </span>
                <span className="text-base font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                  {formatToman(calculation.totalBatchProfit)}
                </span>
              </div>
            </div>

            {/* Column 2: Per-Kilogram Pricing Focal Anchor */}
            <div className="flex flex-col justify-between bg-slate-50/40 px-4 py-4 sm:px-6">
              <div className="divide-y divide-slate-200/70">
                <div className="flex items-center justify-between gap-4 pb-3">
                  <span className="text-sm text-slate-600">
                    بهای تمام‌شده هر کیلوگرم
                  </span>
                  <span className="text-base font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatToman(calculation.costPerKg)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-sm text-slate-600">
                    مقدار سود در هر کیلو ({formatPercent(calculation.profitPercent)})
                  </span>
                  <span className="text-base font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatToman(calculation.profitPerKg)}
                  </span>
                </div>
              </div>

              {/* Dominant Single Focal Anchor: Final Selling Price per 1 kg */}
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-4">
                <div>
                  <div className="text-xs font-medium text-emerald-800">
                    قیمت نهایی فروش هر کیلوگرم
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-700/80 tabular-nums">
                    مجموع فروش کل این تولید: {formatToman(calculation.totalBatchRevenue)}
                  </div>
                </div>
                <div className="text-2xl font-bold tracking-tight text-emerald-800 tabular-nums whitespace-nowrap">
                  {formatToman(calculation.sellingPricePerKg)}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm text-slate-600 sm:px-5">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 shrink-0 text-slate-400" />
            <span>
              در حالت «برگه کارگاه»، قیمت‌های خرید و سود برای حفظ محرمانگی مالی مخفی شده‌اند.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSheetMode('full')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
          >
            نمایش برگه مالی و قیمت‌ها
          </button>
        </section>
      )}
    </div>
  );
};
