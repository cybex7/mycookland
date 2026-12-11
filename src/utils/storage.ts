/**
 * Versioned browser localStorage persistence and strict runtime schema validation.
 *
 * Used both on app startup (offline-first local cache) and when importing user-supplied
 * JSON backup files in Tab 4 (SettingsTab) so corrupt files can never overwrite state.
 */

import { createInitialWorkshopData, DEFAULT_SETTINGS } from '../data/sampleData';
import type {
  MaterialCategory,
  MaterialItem,
  PricingMode,
  Recipe,
  UnitType,
  WorkshopData,
} from '../types';

const STORAGE_KEY = 'nooshinpaz_workshop_data_v1';

const VALID_UNITS: UnitType[] = ['kg', 'g', 'm', 'count', 'hour'];
const VALID_CATEGORIES: MaterialCategory[] = ['raw_material', 'production_cost'];
const VALID_PRICING_MODES: PricingMode[] = ['margin', 'markup'];

/**
 * Loads persisted WorkshopData from localStorage, applying non-destructive schema
 * migrations when upgrading older versions (e.g., v1 -> v2 default Markup switch).
 */
export function loadWorkshopData(): WorkshopData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialWorkshopData();
      saveWorkshopData(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const validated = validateWorkshopData(parsed);
    if (validated.ok && validated.data) {
      const rawVersion =
        parsed && typeof parsed === 'object' && typeof parsed.version === 'number'
          ? parsed.version
          : 1;
      // One-time migration: v1 defaulted to Margin; v2 switches default to Markup without losing user data
      if (rawVersion < 2) {
        const migrated: WorkshopData = {
          ...validated.data,
          version: 2,
          settings: {
            ...validated.data.settings,
            pricingMode: 'markup',
          },
        };
        saveWorkshopData(migrated);
        return migrated;
      }
      return validated.data;
    }
  } catch {
    // Fall back to starter workshop data if storage is unavailable or corrupted
  }
  return createInitialWorkshopData();
}

/** Writes the entire WorkshopData snapshot to localStorage. */
export function saveWorkshopData(data: WorkshopData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors silently; JSON & Google Sheets backups remain available
  }
}

export interface ValidationResult {
  ok: boolean;
  data?: WorkshopData;
  error?: string;
}

/**
 * Validates and sanitizes an unknown JSON payload into a safe WorkshopData object.
 * Rejects malformed payloads with a Persian error message for UI alerts.
 */
export function validateWorkshopData(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'ساختار فایل پشتیبان نامعتبر است.' };
  }

  const obj = input as Record<string, unknown>;
  if (!Array.isArray(obj.materials) || !Array.isArray(obj.recipes)) {
    return {
      ok: false,
      error: 'فایل انتخاب‌شده فاقد لیست مواد اولیه یا دستور پخت‌ها است.',
    };
  }

  const materials: MaterialItem[] = [];
  for (const rawMat of obj.materials) {
    if (!rawMat || typeof rawMat !== 'object') continue;
    const m = rawMat as Record<string, unknown>;
    if (typeof m.id !== 'string' || typeof m.name !== 'string' || !m.name.trim()) {
      continue;
    }
    const unit = VALID_UNITS.includes(m.unit as UnitType) ? (m.unit as UnitType) : 'kg';
    const category = VALID_CATEGORIES.includes(m.category as MaterialCategory)
      ? (m.category as MaterialCategory)
      : 'raw_material';
    const packageSize =
      typeof m.packageSize === 'number' && Number.isFinite(m.packageSize) && m.packageSize > 0
        ? m.packageSize
        : 1;
    const packagePrice =
      typeof m.packagePrice === 'number' && Number.isFinite(m.packagePrice) && m.packagePrice >= 0
        ? m.packagePrice
        : 0;

    materials.push({
      id: m.id,
      name: m.name.trim(),
      category,
      unit,
      packageSize,
      packagePrice,
      isSample: Boolean(m.isSample),
    });
  }

  const recipes: Recipe[] = [];
  for (const rawRec of obj.recipes) {
    if (!rawRec || typeof rawRec !== 'object') continue;
    const r = rawRec as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.name !== 'string' || !r.name.trim()) {
      continue;
    }
    const baseYieldKg =
      typeof r.baseYieldKg === 'number' && Number.isFinite(r.baseYieldKg) && r.baseYieldKg > 0
        ? r.baseYieldKg
        : 1;

    const parseLines = (arr: unknown) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((line): line is Record<string, unknown> => Boolean(line && typeof line === 'object'))
        .map((line, index) => ({
          id: typeof line.id === 'string' ? line.id : `line_${index}_${Date.now()}`,
          materialId: typeof line.materialId === 'string' ? line.materialId : '',
          quantity:
            typeof line.quantity === 'number' && Number.isFinite(line.quantity) && line.quantity >= 0
              ? line.quantity
              : 0,
        }))
        .filter((line) => line.materialId !== '');
    };

    recipes.push({
      id: r.id,
      name: r.name.trim(),
      baseYieldKg,
      ingredients: parseLines(r.ingredients),
      additionalCosts: parseLines(r.additionalCosts),
      overrideMargins: Boolean(r.overrideMargins),
      customOverheadPercent:
        typeof r.customOverheadPercent === 'number' && Number.isFinite(r.customOverheadPercent)
          ? Math.max(0, r.customOverheadPercent)
          : undefined,
      customProfitPercent:
        typeof r.customProfitPercent === 'number' && Number.isFinite(r.customProfitPercent)
          ? Math.max(0, r.customProfitPercent)
          : undefined,
      updatedAt:
        typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
      isSample: Boolean(r.isSample),
    });
  }

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const overheadPercent =
    typeof rawSettings.overheadPercent === 'number' &&
    Number.isFinite(rawSettings.overheadPercent) &&
    rawSettings.overheadPercent >= 0
      ? rawSettings.overheadPercent
      : DEFAULT_SETTINGS.overheadPercent;

  const profitPercent =
    typeof rawSettings.profitPercent === 'number' &&
    Number.isFinite(rawSettings.profitPercent) &&
    rawSettings.profitPercent >= 0
      ? rawSettings.profitPercent
      : DEFAULT_SETTINGS.profitPercent;

  const pricingMode = VALID_PRICING_MODES.includes(rawSettings.pricingMode as PricingMode)
    ? (rawSettings.pricingMode as PricingMode)
    : DEFAULT_SETTINGS.pricingMode;

  return {
    ok: true,
    data: {
      version: 2,
      materials,
      recipes,
      settings: {
        overheadPercent,
        profitPercent,
        pricingMode,
      },
    },
  };
}
