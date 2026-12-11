/**
 * @file Master Raw Materials & Production Costs table (`MaterialsTab`).
 *
 * Serves as the single source of truth for unit prices across the entire workshop.
 * Users enter purchase package size and package price (e.g., 5 kg spice sack or
 * 50 m casing roll), and the derived unit price (`packagePrice / packageSize`)
 * propagates immediately to every recipe and calculator output.
 *
 * Key UX guarantees:
 * - Column 2 renders a compact 2-line `<textarea>` so long Persian material names
 *   wrap cleanly without pushing numeric columns off screen on mobile.
 * - Deleting an item checks `usageByMaterial` and warns the user via `ConfirmDialog`
 *   listing every referencing recipe.
 */

import React, { useMemo, useState } from 'react';
import { Package, Plus, Search, Trash2, X } from 'lucide-react';
import type { MaterialCategory, MaterialItem, Recipe, UnitType } from '../types';
import { getMaterialUnitPrice } from '../utils/calculations';
import {
  CATEGORY_LABELS,
  createId,
  formatPersianNumber,
  formatToman,
  UNIT_LABELS,
  UNIT_OPTIONS,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { NumericInput } from './NumericInput';

interface MaterialsTabProps {
  materials: MaterialItem[];
  recipes: Recipe[];
  /** Controls visibility of the one-click "Clear sample data" button. */
  hasSampleData: boolean;
  onAddMaterial: (item: MaterialItem) => void;
  onUpdateMaterial: (id: string, patch: Partial<MaterialItem>) => void;
  onDeleteMaterial: (id: string) => void;
  onClearSampleData: () => void;
}

export const MaterialsTab: React.FC<MaterialsTabProps> = ({
  materials,
  recipes,
  hasSampleData,
  onAddMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onClearSampleData,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // New material form state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<MaterialCategory>('raw_material');
  const [newUnit, setNewUnit] = useState<UnitType>('kg');
  const [newPackageSize, setNewPackageSize] = useState<number>(1);
  const [newPackagePrice, setNewPackagePrice] = useState<number>(0);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirm modals
  const [deleteTarget, setDeleteTarget] = useState<MaterialItem | null>(null);
  const [confirmClearSample, setConfirmClearSample] = useState(false);

  // Map materialId -> referencing recipe names for live usage info & delete protection
  const usageByMaterial = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const recipe of recipes) {
      const seen = new Set<string>();
      for (const line of [...recipe.ingredients, ...recipe.additionalCosts]) {
        if (seen.has(line.materialId)) continue;
        seen.add(line.materialId);
        const list = map.get(line.materialId) || [];
        list.push(recipe.name);
        map.set(line.materialId, list);
      }
    }
    return map;
  }, [recipes]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return item.name.toLowerCase().includes(q);
    });
  }, [materials, searchQuery, categoryFilter]);

  const previewUnitPrice =
    newPackageSize > 0 && newPackagePrice >= 0
      ? newPackagePrice / newPackageSize
      : 0;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('وارد کردن نام ماده اولیه یا هزینه الزامی است.');
      return;
    }
    if (!Number.isFinite(newPackageSize) || newPackageSize <= 0) {
      setFormError('وزن یا مقدار بسته باید بزرگ‌تر از صفر باشد.');
      return;
    }

    onAddMaterial({
      id: createId('mat'),
      name: trimmed,
      category: newCategory,
      unit: newUnit,
      packageSize: newPackageSize,
      packagePrice: Math.max(0, newPackagePrice),
      isSample: false,
    });

    setNewName('');
    setNewPackageSize(1);
    setNewPackagePrice(0);
    setFormError(null);
    setShowAddForm(false);
  };

  const affectedRecipesForDelete = deleteTarget
    ? usageByMaterial.get(deleteTarget.id) || []
    : [];

  return (
    <div className="space-y-5">
      {/* Top Search, Filter & Actions Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی ماده اولیه یا هزینه..."
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            {/* Category Segmented Filter */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 self-start sm:self-auto"
              role="group"
              aria-label="فیلتر دسته‌بندی مواد"
            >
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'raw_material', label: 'مواد اولیه' },
                  { id: 'production_cost', label: 'بسته‌بندی و دستمزد' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    categoryFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSampleData && (
              <button
                type="button"
                onClick={() => setConfirmClearSample(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>پاک کردن داده‌های نمونه</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showAddForm ? 'بستن فرم افزودن' : 'افزودن ماده جدید'}</span>
            </button>
          </div>
        </div>

        <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          تغییر قیمت هر ماده در جدول زیر به‌صورت خودکار و آنی روی تمام دستور پخت‌ها و محاسبات تولید اعمال می‌شود.
        </p>
      </section>

      {/* Collapsible Add Material Panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              ثبت ماده اولیه یا هزینه جدید
            </h3>
            <div className="text-xs font-semibold text-emerald-800 tabular-nums">
              قیمت واحد محاسبه‌شده: {formatToman(previewUnitPrice)} /{' '}
              {UNIT_LABELS[newUnit]}
            </div>
          </div>

          {formError && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                نام ماده اولیه / هزینه
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="مثلاً: ران مرغ بی‌استخوان یا کاور متری"
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                دسته‌بندی
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MaterialCategory)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="raw_material">{CATEGORY_LABELS.raw_material}</option>
                <option value="production_cost">{CATEGORY_LABELS.production_cost}</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                واحد اندازه‌گیری
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as UnitType)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                وزن / مقدار بسته
              </label>
              <NumericInput
                value={newPackageSize}
                onChange={setNewPackageSize}
                allowDecimal={true}
                maxDecimals={3}
                min={0}
                suffix={UNIT_LABELS[newUnit]}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-14 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                قیمت خرید (تومان)
              </label>
              <NumericInput
                value={newPackagePrice}
                onChange={setNewPackagePrice}
                allowDecimal={false}
                min={0}
                placeholder="مثلاً ۵۰۰٬۰۰۰"
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="min-h-[38px] rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              ثبت در بانک مواد
            </button>
          </div>
        </form>
      )}

      {/* Editable Raw Materials Spreadsheet Table */}
      {materials.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Package className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            بانک مواد اولیه خالی است
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            قیمت خرید مواد اولیه، کاور، بسته‌بندی و نرخ ساعتی دستمزدها را اینجا ثبت کنید تا در همه دستور پخت‌ها استفاده شوند.
          </p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>افزودن اولین ماده اولیه</span>
          </button>
        </section>
      ) : filteredMaterials.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
          موردی با فیلتر یا جستجوی فعلی یافت نشد.
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-right text-sm">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="w-10 px-2 py-3 text-center">ردیف</th>
                  <th className="w-[140px] max-w-[155px] sm:w-[170px] sm:max-w-[185px] px-2.5 py-3">
                    نام ماده اولیه / هزینه
                  </th>
                  <th className="w-36 px-2.5 py-3">دسته‌بندی</th>
                  <th className="w-24 px-2.5 py-3">واحد</th>
                  <th className="w-28 px-2.5 py-3 text-left whitespace-nowrap">
                    وزن/مقدار بسته
                  </th>
                  <th className="w-36 px-2.5 py-3 text-left whitespace-nowrap">
                    قیمت خرید (تومان)
                  </th>
                  <th className="w-40 px-2.5 py-3 text-left whitespace-nowrap">
                    قیمت واحد محاسبه‌شده
                  </th>
                  <th className="w-12 px-2 py-3 text-center">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMaterials.map((item, idx) => {
                  const unitPrice = getMaterialUnitPrice(item);
                  const usedIn = usageByMaterial.get(item.id) || [];
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors hover:bg-emerald-50/30 ${
                        idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="px-2 py-2.5 text-center text-xs text-slate-500 tabular-nums align-top sm:align-middle">
                        {formatPersianNumber(idx + 1, 0)}
                      </td>
                      <td className="w-[140px] max-w-[155px] sm:w-[170px] sm:max-w-[185px] px-2.5 py-2">
                        <textarea
                          rows={2}
                          aria-label="نام ماده اولیه"
                          value={item.name}
                          onChange={(e) =>
                            onUpdateMaterial(item.id, {
                              name: e.target.value.replace(/\r?\n/g, ' '),
                            })
                          }
                          className="w-full resize-none rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs sm:text-sm font-medium leading-snug text-slate-900 transition-colors hover:border-slate-300 focus:border-emerald-600 focus:bg-white focus:outline-none"
                        />
                        {usedIn.length > 0 && (
                          <div className="px-1.5 text-[11px] text-slate-400 tabular-nums">
                            مصرف در {formatPersianNumber(usedIn.length, 0)} دستور پخت
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label="دسته‌بندی"
                          value={item.category}
                          onChange={(e) =>
                            onUpdateMaterial(item.id, {
                              category: e.target.value as MaterialCategory,
                            })
                          }
                          className="min-h-[36px] w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="raw_material">
                            {CATEGORY_LABELS.raw_material}
                          </option>
                          <option value="production_cost">
                            {CATEGORY_LABELS.production_cost}
                          </option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label="واحد"
                          value={item.unit}
                          onChange={(e) =>
                            onUpdateMaterial(item.id, {
                              unit: e.target.value as UnitType,
                            })
                          }
                          className="min-h-[36px] w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
                        >
                          {UNIT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <NumericInput
                          ariaLabel="وزن یا مقدار بسته"
                          value={item.packageSize}
                          onChange={(val) =>
                            onUpdateMaterial(item.id, {
                              packageSize: val > 0 ? val : 1,
                            })
                          }
                          allowDecimal={true}
                          maxDecimals={3}
                          min={0.001}
                          className="min-h-[36px] w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <NumericInput
                          ariaLabel="قیمت خرید بسته"
                          value={item.packagePrice}
                          onChange={(val) =>
                            onUpdateMaterial(item.id, {
                              packagePrice: Math.max(0, val),
                            })
                          }
                          allowDecimal={false}
                          min={0}
                          className="min-h-[36px] w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 text-left tabular-nums whitespace-nowrap">
                        <div className="font-bold text-emerald-700">
                          {formatToman(unitPrice)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          به ازای هر ۱ {UNIT_LABELS[item.unit]}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`حذف ${item.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Delete Material Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف ماده اولیه از بانک اطلاعات"
        description={
          deleteTarget
            ? affectedRecipesForDelete.length > 0
              ? `آیتم «${deleteTarget.name}» در ${formatPersianNumber(affectedRecipesForDelete.length, 0)} دستور پخت استفاده شده است. با حذف آن، قیمت این آیتم در دستورهای زیر صفر خواهد شد:`
              : `آیا از حذف «${deleteTarget.name}» از بانک مواد اولیه اطمینان دارید؟`
            : ''
        }
        details={affectedRecipesForDelete}
        confirmLabel="تایید و حذف"
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteMaterial(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />

      {/* Clear Sample Data Confirmation */}
      <ConfirmDialog
        open={confirmClearSample}
        title="پاک کردن داده‌های نمونه کارگاه"
        description="تمام مواد اولیه و دستور پخت‌های نمونه پیش‌فرض حذف می‌شوند تا اطلاعات واقعی کارگاه خودتان را وارد کنید. داده‌هایی که خودتان ساخته‌اید دست‌نخورده باقی می‌مانند."
        confirmLabel="پاک کردن داده‌های نمونه"
        variant="danger"
        onCancel={() => setConfirmClearSample(false)}
        onConfirm={() => {
          onClearSampleData();
          setConfirmClearSample(false);
        }}
      />
    </div>
  );
};
