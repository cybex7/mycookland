/**
 * Export and sharing utilities:
 * - RTL plain-text prep list builder for WhatsApp/Telegram (`staff` hides costs; `full` includes pricing)
 * - Full WorkshopData JSON backup downloader
 * - UTF-8 BOM (`\uFEFF`) CSV exporters so Persian text opens cleanly in Microsoft Excel
 */

import type {
  MaterialItem,
  PrepSheetMode,
  ProductionCalculation,
  Recipe,
  WorkshopData,
} from '../types';
import { getMaterialUnitPrice } from './calculations';
import {
  CATEGORY_LABELS,
  formatPercent,
  formatPersianDate,
  formatPersianNumber,
  formatScaledQuantity,
  formatToman,
  UNIT_LABELS,
} from './format';

/** Escapes commas, quotes, and newlines per RFC 4180 CSV rules. */
function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Triggers a client-side file download from an in-memory Blob without opening popups. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a formatted Persian text summary for clipboard sharing.
 * - `mode === 'staff'`: hides unit prices, totals, and profit margins for kitchen staff
 * - `mode === 'full'`: includes complete unit costs, overhead, selling price, and profit
 */
export function buildPrepListText(
  calc: ProductionCalculation,
  mode: PrepSheetMode
): string {
  const lines: string[] = [];
  const today = formatPersianDate(new Date().toISOString());

  lines.push(
    mode === 'staff'
      ? `برگه آماده‌سازی کارگاه — نوشین‌پز`
      : `برگه کامل بهای تولید — نوشین‌پز`
  );
  lines.push(`محصول: ${calc.recipeName}`);
  lines.push(`مقدار تولید هدف: ${formatPersianNumber(calc.targetYieldKg, 3)} کیلوگرم`);
  lines.push(`تاریخ: ${today}`);
  lines.push('────────────────────────────');

  if (calc.ingredientRows.length > 0) {
    lines.push('مواد اولیه:');
    calc.ingredientRows.forEach((row, idx) => {
      const qty = formatScaledQuantity(row.requiredAmount, row.unit);
      const qtyStr = qty.secondary ? `${qty.primary} (${qty.secondary})` : qty.primary;
      if (mode === 'staff') {
        lines.push(`${formatPersianNumber(idx + 1, 0)}. ${row.name}: ${qtyStr}`);
      } else {
        lines.push(
          `${formatPersianNumber(idx + 1, 0)}. ${row.name} | مقدار: ${qtyStr} | فی: ${formatToman(row.unitPrice, false)} | جمع: ${formatToman(row.totalCost)}`
        );
      }
    });
  }

  if (calc.additionalCostRows.length > 0) {
    lines.push('');
    lines.push(mode === 'staff' ? 'بسته‌بندی و ملزومات:' : 'هزینه‌های جانبی تولید:');
    calc.additionalCostRows.forEach((row, idx) => {
      const qty = formatScaledQuantity(row.requiredAmount, row.unit);
      const qtyStr = qty.secondary ? `${qty.primary} (${qty.secondary})` : qty.primary;
      if (mode === 'staff') {
        lines.push(`${formatPersianNumber(idx + 1, 0)}. ${row.name}: ${qtyStr}`);
      } else {
        lines.push(
          `${formatPersianNumber(idx + 1, 0)}. ${row.name} | مقدار: ${qtyStr} | فی: ${formatToman(row.unitPrice, false)} | جمع: ${formatToman(row.totalCost)}`
        );
      }
    });
  }

  if (mode === 'full') {
    lines.push('────────────────────────────');
    lines.push(`کل هزینه‌های مستقیم: ${formatToman(calc.directCost)}`);
    lines.push(
      `هزینه سربار و استهلاک (${formatPercent(calc.overheadPercent)}): ${formatToman(calc.overheadCost)}`
    );
    lines.push(`بهای تمام‌شده کل تولید: ${formatToman(calc.totalBatchCost)}`);
    lines.push(`بهای تمام‌شده هر کیلوگرم: ${formatToman(calc.costPerKg)}`);
    lines.push(
      `قیمت نهایی فروش هر کیلوگرم (سود ${formatPercent(calc.profitPercent)}): ${formatToman(calc.sellingPricePerKg)}`
    );
    lines.push(`مقدار سود در هر کیلو: ${formatToman(calc.profitPerKg)}`);
    lines.push(`سود کل این تولید: ${formatToman(calc.totalBatchProfit)}`);
  }

  return lines.join('\n');
}

export function exportWorkshopJson(data: WorkshopData): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `nooshinpaz-backup-${dateStamp}.json`);
}

export function exportProductionCsv(
  calc: ProductionCalculation,
  mode: PrepSheetMode
): void {
  const rows: (string | number)[][] = [];
  const allRows = [...calc.ingredientRows, ...calc.additionalCostRows];

  if (mode === 'staff') {
    rows.push(['محصول', calc.recipeName, 'مقدار تولید هدف (کیلوگرم)', calc.targetYieldKg]);
    rows.push([]);
    rows.push(['ردیف', 'بخش', 'نام ماده اولیه / آیتم', 'مقدار مورد نیاز', 'واحد']);
    allRows.forEach((row, index) => {
      const qty = formatScaledQuantity(row.requiredAmount, row.unit);
      rows.push([
        index + 1,
        CATEGORY_LABELS[row.category],
        row.name,
        qty.primary,
        UNIT_LABELS[row.unit],
      ]);
    });
  } else {
    rows.push(['محصول', calc.recipeName, 'مقدار تولید هدف (کیلوگرم)', calc.targetYieldKg]);
    rows.push([]);
    rows.push([
      'ردیف',
      'بخش',
      'نام ماده اولیه / هزینه',
      'قیمت واحد (تومان)',
      'واحد',
      'مقدار مورد نیاز',
      'قیمت کل آیتم (تومان)',
    ]);
    allRows.forEach((row, index) => {
      const qty = formatScaledQuantity(row.requiredAmount, row.unit);
      rows.push([
        index + 1,
        CATEGORY_LABELS[row.category],
        row.name,
        Math.round(row.unitPrice),
        UNIT_LABELS[row.unit],
        qty.primary,
        Math.round(row.totalCost),
      ]);
    });
    rows.push([]);
    rows.push(['خلاصه مالی تولید']);
    rows.push(['کل هزینه‌های مستقیم (تومان)', Math.round(calc.directCost)]);
    rows.push([`هزینه سربار و استهلاک (${calc.overheadPercent}%)`, Math.round(calc.overheadCost)]);
    rows.push(['بهای تمام‌شده کل تولید (تومان)', Math.round(calc.totalBatchCost)]);
    rows.push(['بهای تمام‌شده هر کیلوگرم (تومان)', Math.round(calc.costPerKg)]);
    rows.push([`قیمت نهایی فروش هر کیلوگرم (سود ${calc.profitPercent}%)`, Math.round(calc.sellingPricePerKg)]);
    rows.push(['سود هر کیلوگرم (تومان)', Math.round(calc.profitPerKg)]);
    rows.push(['سود کل این تولید (تومان)', Math.round(calc.totalBatchProfit)]);
  }

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  // Prefix UTF-8 BOM so Microsoft Excel opens Persian characters cleanly
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `nooshinpaz-production-${dateStamp}.csv`);
}

export function exportMaterialsCsv(materials: MaterialItem[]): void {
  const rows: (string | number)[][] = [
    [
      'ردیف',
      'نام ماده اولیه / هزینه',
      'دسته‌بندی',
      'واحد',
      'وزن/مقدار بسته',
      'قیمت خرید بسته (تومان)',
      'قیمت واحد (تومان)',
    ],
  ];

  materials.forEach((m, index) => {
    rows.push([
      index + 1,
      m.name,
      CATEGORY_LABELS[m.category],
      UNIT_LABELS[m.unit],
      m.packageSize,
      Math.round(m.packagePrice),
      Math.round(getMaterialUnitPrice(m)),
    ]);
  });

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `nooshinpaz-materials-${dateStamp}.csv`);
}

export function exportRecipesSummaryCsv(
  recipes: Recipe[],
  calcByRecipe: Map<string, ProductionCalculation>
): void {
  const rows: (string | number)[][] = [
    [
      'ردیف',
      'نام محصول / دستور',
      'خروجی پایه (کیلوگرم)',
      'هزینه مستقیم کل (تومان)',
      'سربار (%)',
      'بهای تمام‌شده هر کیلوگرم (تومان)',
      'سود (%)',
      'قیمت فروش هر کیلوگرم (تومان)',
      'سود هر کیلوگرم (تومان)',
    ],
  ];

  recipes.forEach((rec, index) => {
    const calc = calcByRecipe.get(rec.id);
    if (!calc) return;
    rows.push([
      index + 1,
      rec.name,
      rec.baseYieldKg,
      Math.round(calc.directCost),
      calc.overheadPercent,
      Math.round(calc.costPerKg),
      calc.profitPercent,
      Math.round(calc.sellingPricePerKg),
      Math.round(calc.profitPerKg),
    ]);
  });

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `nooshinpaz-recipes-${dateStamp}.csv`);
}
