/**
 * @file Global Workshop Settings, Cloud Sync & Backup Tab (`SettingsTab`).
 *
 * Groups all administrative workshop controls:
 * 1. Global overhead % and profit % defaults plus pricing mode toggle
 *    (default `'markup'` for direct-to-consumer sales vs `'margin'`), with a
 *    live 100,000 Toman comparison example so the user immediately sees the
 *    difference between both formulas.
 * 2. Personal Google Sheets cloud database card (`GoogleSheetsSyncCard`).
 * 3. Offline JSON backup/restore (validated via `validateWorkshopData`),
 *    Persian Excel CSV exports, sample-data reset, PWA install button, and
 *    reopenable welcome walkthrough trigger.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FileSpreadsheet,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  GlobalSettings,
  PricingMode,
  ProductionCalculation,
  WorkshopData,
} from '../types';
import { buildMaterialsMap, calculateProduction } from '../utils/calculations';
import {
  exportMaterialsCsv,
  exportRecipesSummaryCsv,
  exportWorkshopJson,
} from '../utils/export';
import {
  formatPercent,
  formatPersianNumber,
  formatToman,
} from '../utils/format';
import { validateWorkshopData } from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';
import { NumericInput } from './NumericInput';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsTabProps {
  data: WorkshopData;
  onUpdateSettings: (patch: Partial<GlobalSettings>) => void;
  onImportBackup: (restored: WorkshopData) => void;
  onResetToSampleData: () => void;
  /** Reopens the multi-page `WelcomeGuideModal` on demand. */
  onOpenGuide: () => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  data,
  onUpdateSettings,
  onImportBackup,
  onResetToSampleData,
  onOpenGuide,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<WorkshopData | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmResetSample, setConfirmResetSample] = useState(false);

  const materialsMap = useMemo(
    () => buildMaterialsMap(data.materials),
    [data.materials]
  );

  // Live 100,000 Toman benchmark illustrating Markup vs Margin pricing side-by-side
  const exampleCostPerKg = 100000;
  const effectiveExampleProfit =
    data.settings.pricingMode === 'margin'
      ? Math.min(Math.max(data.settings.profitPercent, 0), 95)
      : Math.max(data.settings.profitPercent, 0);

  const exampleMarginPrice =
    1 - Math.min(effectiveExampleProfit, 95) / 100 > 0
      ? exampleCostPerKg / (1 - Math.min(effectiveExampleProfit, 95) / 100)
      : exampleCostPerKg;
  const exampleMarkupPrice =
    exampleCostPerKg * (1 + effectiveExampleProfit / 100);

  const handleExportJson = () => {
    exportWorkshopJson(data);
    onNotify('فایل پشتیبان کامل کارگاه (JSON) دانلود شد.', 'success');
  };

  const handleSelectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const result = validateWorkshopData(parsed);
        if (!result.ok || !result.data) {
          setImportError(result.error || 'فایل پشتیبان معتبر نیست.');
          return;
        }
        setPendingImport(result.data);
      } catch {
        setImportError(
          'فایل انتخاب‌شده فرمت JSON معتبر ندارد و قابل خواندن نیست.'
        );
      }
    };
    reader.onerror = () => {
      setImportError('خطا در خواندن فایل انتخاب‌شده. لطفاً دوباره تلاش کنید.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExportMaterialsCsv = () => {
    if (data.materials.length === 0) {
      onNotify('بانک مواد اولیه خالی است و موردی برای خروجی وجود ندارد.', 'warning');
      return;
    }
    exportMaterialsCsv(data.materials);
    onNotify('فایل اکسل بانک مواد اولیه (CSV) دانلود شد.', 'success');
  };

  const handleExportRecipesCsv = () => {
    if (data.recipes.length === 0) {
      onNotify('دستور پختی برای خروجی اکسل ثبت نشده است.', 'warning');
      return;
    }
    const calcMap = new Map<string, ProductionCalculation>();
    for (const rec of data.recipes) {
      calcMap.set(
        rec.id,
        calculateProduction(rec, rec.baseYieldKg, materialsMap, data.settings)
      );
    }
    exportRecipesSummaryCsv(data.recipes, calcMap);
    onNotify('فایل اکسل لیست قیمت دستور پخت‌ها (CSV) دانلود شد.', 'success');
  };

  const handlePricingModeChange = (mode: PricingMode) => {
    const patch: Partial<GlobalSettings> = { pricingMode: mode };
    if (mode === 'margin' && data.settings.profitPercent >= 100) {
      patch.profitPercent = 95;
    }
    onUpdateSettings(patch);
  };

  return (
    <div className="space-y-6">
      {/* Section 0: Personal Google Sheets Database Sync */}
      <GoogleSheetsSyncCard
        data={data}
        onReplaceDataFromSheet={onImportBackup}
        onNotify={onNotify}
      />

      {/* Section 1: Global Pricing & Overhead Percentages */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            تنظیمات پیش‌فرض سربار و حاشیه سود
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            این درصدها به‌صورت خودکار برای تمام دستور پخت‌ها اعمال می‌شوند (مگر آنکه در یک دستور خاص مقدار اختصاصی تعیین شده باشد).
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="global-overhead"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              درصد سربار و استهلاک تجهیزات
            </label>
            <p className="mb-2 text-xs text-slate-500">
              شامل برق، گاز، آب، اجاره کارگاه، تعمیرات و استهلاک دستگاه‌ها (پیش‌فرض ۲۰٪)
            </p>
            <NumericInput
              id="global-overhead"
              value={data.settings.overheadPercent}
              onChange={(val) =>
                onUpdateSettings({ overheadPercent: Math.max(0, val) })
              }
              allowDecimal={true}
              maxDecimals={1}
              min={0}
              max={300}
              suffix="درصد"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3.5 pl-14 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div>
            <label
              htmlFor="global-profit"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              درصد سود محصول
            </label>
            <p className="mb-2 text-xs text-slate-500">
              درصد سود مورد نظر برای محاسبه قیمت نهایی فروش هر کیلوگرم (پیش‌فرض ۲۵٪)
            </p>
            <NumericInput
              id="global-profit"
              value={data.settings.profitPercent}
              onChange={(val) => {
                const maxVal = data.settings.pricingMode === 'margin' ? 95 : 500;
                onUpdateSettings({
                  profitPercent: Math.min(Math.max(0, val), maxVal),
                });
              }}
              allowDecimal={true}
              maxDecimals={1}
              min={0}
              max={data.settings.pricingMode === 'margin' ? 95 : 500}
              suffix="درصد"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3.5 pl-14 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
            {data.settings.pricingMode === 'margin' && (
              <p className="mt-1 text-[11px] text-slate-400">
                در حالت حاشیه سود (Margin)، حداکثر مقدار مجاز ۹۵٪ است.
              </p>
            )}
          </div>
        </div>

        {/* Pricing Formula Mode Selector */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            فرمول محاسبه قیمت نهایی فروش
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            انتخاب کنید درصد سود به روش حاشیه سود از قیمت فروش محاسبه شود یا به‌عنوان درصد افزوده روی بهای تمام‌شده.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => handlePricingModeChange('markup')}
              className={`rounded-xl border p-4 text-right transition-colors ${
                data.settings.pricingMode === 'markup'
                  ? 'border-emerald-600 bg-emerald-50/50'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  سود روی بهای تمام‌شده (Markup — پیش‌فرض)
                </span>
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                    data.settings.pricingMode === 'markup'
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300 bg-white'
                  }`}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                فرمول: بهای هر کیلو × (۱ + درصد سود) — مناسب فروش مستقیم به مصرف‌کننده
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                مثال با بهای {formatToman(exampleCostPerKg)} و سود{' '}
                {formatPercent(effectiveExampleProfit)}: قیمت فروش{' '}
                <strong className="font-semibold text-emerald-800">
                  {formatToman(exampleMarkupPrice)}
                </strong>
              </p>
            </button>

            <button
              type="button"
              onClick={() => handlePricingModeChange('margin')}
              className={`rounded-xl border p-4 text-right transition-colors ${
                data.settings.pricingMode === 'margin'
                  ? 'border-emerald-600 bg-emerald-50/50'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  حاشیه سود از فروش (Margin)
                </span>
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                    data.settings.pricingMode === 'margin'
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300 bg-white'
                  }`}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                فرمول: بهای هر کیلو ÷ (۱ − درصد سود) — مناسب فروش عمده و تخفیف‌دار
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                مثال با بهای {formatToman(exampleCostPerKg)} و سود{' '}
                {formatPercent(effectiveExampleProfit)}: قیمت فروش{' '}
                <strong className="font-semibold text-emerald-800">
                  {formatToman(exampleMarginPrice)}
                </strong>
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Local Backup, Restore & Excel Export */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              پشتیبان‌گیری، بازیابی و خروجی اکسل
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              اطلاعات شما به‌طور خودکار در حافظه دستگاه ذخیره می‌شود. برای اطمینان هنگام تعویض گوشی یا پاک کردن حافظه مرورگر، مرتب فایل پشتیبان تهیه کنید.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>
              {formatPersianNumber(data.materials.length, 0)} ماده اولیه ·{' '}
              {formatPersianNumber(data.recipes.length, 0)} دستور پخت ذخیره شده
            </span>
          </div>
        </div>

        {importError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
          >
            {importError}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* JSON Backup & Restore */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              فایل پشتیبان کامل برنامه (JSON)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              شامل تمام قیمت‌های مواد اولیه، فرمولاسیون‌ها و درصدهای تنظیمات کارگاه برای انتقال بین موبایل و کامپیوتر.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>دانلود فایل پشتیبان JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                <span>بازیابی فایل پشتیبان</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSelectBackupFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Excel CSV Exports */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              خروجی اکسل فارسی (CSV با UTF-8 BOM)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              فایل‌های CSV با استاندارد UTF-8 BOM تولید می‌شوند تا حروف فارسی بدون به‌هم‌ریختگی مستقیماً در Microsoft Excel باز شوند.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportRecipesCsv}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>اکسل لیست قیمت دستور پخت‌ها</span>
              </button>

              <button
                type="button"
                onClick={handleExportMaterialsCsv}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>اکسل بانک مواد اولیه</span>
              </button>
            </div>
          </div>
        </div>

        {/* PWA Install, Guide Reopen & Reset Sample Data Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
              <span>مشاهده راهنمای برنامه</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setConfirmResetSample(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>بازگردانی داده‌های نمونه کارگاه</span>
          </button>
        </div>
      </section>

      {/* Confirm Restore JSON Backup */}
      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="تایید بازیابی فایل پشتیبان"
        description="با تایید این عملیات، تمام اطلاعات فعلی جایگزین داده‌های موجود در فایل پشتیبان انتخاب‌شده می‌شود:"
        details={
          pendingImport
            ? [
                `تعداد مواد اولیه و هزینه‌ها: ${formatPersianNumber(pendingImport.materials.length, 0)} مورد`,
                `تعداد دستور پخت‌ها: ${formatPersianNumber(pendingImport.recipes.length, 0)} دستور`,
                `درصد سربار: ${formatPercent(pendingImport.settings.overheadPercent)} · درصد سود: ${formatPercent(pendingImport.settings.profitPercent)}`,
              ]
            : undefined
        }
        confirmLabel="بازیابی اطلاعات"
        variant="primary"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) {
            onImportBackup(pendingImport);
          }
          setPendingImport(null);
        }}
      />

      {/* Confirm Reset to Sample Data */}
      <ConfirmDialog
        open={confirmResetSample}
        title="بازگردانی داده‌های نمونه کارگاه"
        description="تمام مواد اولیه، دستور پخت‌ها و تنظیمات فعلی به حالت نمونه اولیه کارگاه پروتئینی بازنشانی می‌شود. پیشنهاد می‌شود پیش از این کار یک فایل پشتیبان JSON دانلود کنید."
        confirmLabel="بازگردانی داده‌های نمونه"
        variant="danger"
        onCancel={() => setConfirmResetSample(false)}
        onConfirm={() => {
          onResetToSampleData();
          setConfirmResetSample(false);
        }}
      />
    </div>
  );
};
