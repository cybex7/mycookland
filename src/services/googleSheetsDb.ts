/**
 * Per-user Google Sheets personal database adapter (Google Sheets API v4 + Drive API v3).
 *
 * Relational 4-tab RTL spreadsheet schema (`نوشین‌پز — دیتابیس کارگاه`):
 * 1. `مواد_اولیه`   — Raw materials & side costs (normalized package size & price)
 * 2. `دستور_پخت`   — Recipe headers (name, base yield kg, optional margin overrides)
 * 3. `اقلام_دستور` — Normalized recipe line items linked by `recipe_id` & `material_id`
 * 4. `تنظیمات`     — Global overhead %, profit %, pricingMode, schema version, lastSyncedAt
 *
 * Design notes:
 * - Never hardcodes "Sheet1"; always inspects spreadsheet metadata before reading/writing.
 * - Only non-sensitive spreadsheet metadata (ID, title, URL) is cached in localStorage.
 * - All mutating operations MUST be gated behind an explicit ConfirmDialog in the UI.
 */

import { DEFAULT_SETTINGS } from '../data/sampleData';
import type {
  MaterialCategory,
  MaterialItem,
  PricingMode,
  Recipe,
  RecipeLineItem,
  UnitType,
  WorkshopData,
} from '../types';
import { getMaterialUnitPrice } from '../utils/calculations';

export const DEFAULT_SPREADSHEET_TITLE = 'نوشین‌پز — دیتابیس کارگاه';

const SHEET_MATERIALS = 'مواد_اولیه';
const SHEET_RECIPES = 'دستور_پخت';
const SHEET_RECIPE_ITEMS = 'اقلام_دستور';
const SHEET_SETTINGS = 'تنظیمات';

const REQUIRED_SHEETS = [
  SHEET_MATERIALS,
  SHEET_RECIPES,
  SHEET_RECIPE_ITEMS,
  SHEET_SETTINGS,
];

const LINKED_SHEET_META_KEY = 'nooshinpaz_linked_sheet_meta_v1';

const VALID_UNITS: UnitType[] = ['kg', 'g', 'm', 'count', 'hour'];
const VALID_CATEGORIES: MaterialCategory[] = ['raw_material', 'production_cost'];
const VALID_PRICING_MODES: PricingMode[] = ['margin', 'markup'];

export interface LinkedSheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  lastSyncedAt?: string;
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function loadLinkedSheetMeta(): LinkedSheetMeta | null {
  try {
    const raw = window.localStorage.getItem(LINKED_SHEET_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LinkedSheetMeta>;
    if (
      typeof parsed.spreadsheetId === 'string' &&
      parsed.spreadsheetId.trim()
    ) {
      return {
        spreadsheetId: parsed.spreadsheetId.trim(),
        title: parsed.title || DEFAULT_SPREADSHEET_TITLE,
        spreadsheetUrl:
          parsed.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId.trim()}/edit`,
        lastSyncedAt: parsed.lastSyncedAt,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveLinkedSheetMeta(meta: LinkedSheetMeta | null): void {
  try {
    if (!meta) {
      window.localStorage.removeItem(LINKED_SHEET_META_KEY);
    } else {
      window.localStorage.setItem(LINKED_SHEET_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage write errors
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

async function googleFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errBody = (await response.json()) as {
        error?: { message?: string };
      };
      detail = errBody.error?.message || '';
    } catch {
      // ignore non-json error body
    }

    if (response.status === 401) {
      throw new SheetsApiError(
        'نشست گوگل شما منقضی شده است. لطفاً دوباره با حساب گوگل وارد شوید.',
        401
      );
    }
    if (response.status === 403) {
      throw new SheetsApiError(
        'دسترسی به این فایل گوگل شیت وجود ندارد. مطمئن شوید با حساب مالک فایل وارد شده‌اید.',
        403
      );
    }
    if (response.status === 404) {
      throw new SheetsApiError(
        'فایل گوگل شیت مورد نظر پیدا نشد یا ممکن است حذف شده باشد.',
        404
      );
    }
    throw new SheetsApiError(
      detail || 'خطا در ارتباط با سرور Google Sheets. لطفاً دوباره تلاش کنید.',
      response.status
    );
  }

  return (await response.json()) as T;
}

/**
 * Searches user's Google Drive (app-created files via drive.file scope)
 * to automatically find their existing Nooshinpaz database across devices.
 */
export async function findExistingWorkshopSheet(
  accessToken: string
): Promise<LinkedSheetMeta | null> {
  const query = `name='${DEFAULT_SPREADSHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    query
  )}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&pageSize=1`;

  const result = await googleFetch<{
    files?: { id: string; name: string; webViewLink?: string }[];
  }>(url, accessToken);

  const file = result.files?.[0];
  if (!file) return null;

  return {
    spreadsheetId: file.id,
    title: file.name,
    spreadsheetUrl:
      file.webViewLink ||
      `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
  };
}

/**
 * Fetches spreadsheet metadata (title + existing sheet tab names)
 * without ever hardcoding "Sheet1".
 */
export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`;

  const res = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(url, accessToken);

  const sheetTitles = (res.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  return {
    spreadsheetId: res.spreadsheetId,
    title: res.properties?.title || DEFAULT_SPREADSHEET_TITLE,
    spreadsheetUrl:
      res.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${res.spreadsheetId}/edit`,
    sheetTitles,
  };
}

/**
 * Creates a brand-new structured RTL Google Sheet in the user's Google Drive
 * with 4 readable Persian tabs and populates it with their current workshop data.
 */
export async function createWorkshopSpreadsheet(
  data: WorkshopData,
  accessToken: string
): Promise<LinkedSheetMeta> {
  const created = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: DEFAULT_SPREADSHEET_TITLE,
        locale: 'fa_IR',
      },
      sheets: REQUIRED_SHEETS.map((title) => ({
        properties: {
          title,
          rightToLeft: true,
        },
      })),
    }),
  });

  const meta: LinkedSheetMeta = {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || DEFAULT_SPREADSHEET_TITLE,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    lastSyncedAt: new Date().toISOString(),
  };

  await writeWorkshopDataToSheet(meta.spreadsheetId, data, accessToken);
  return meta;
}

/**
 * Ensures all 4 required database tabs exist on the target spreadsheet,
 * then writes clean structured rows for materials, recipes, recipe lines, and settings.
 */
export async function writeWorkshopDataToSheet(
  spreadsheetId: string,
  data: WorkshopData,
  accessToken: string
): Promise<LinkedSheetMeta> {
  const info = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const missingTabs = REQUIRED_SHEETS.filter(
    (name) => !info.sheetTitles.includes(name)
  );

  if (missingTabs.length > 0) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                rightToLeft: true,
              },
            },
          })),
        }),
      }
    );
  }

  // Clear existing ranges first so deleted rows don't linger at the bottom
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: REQUIRED_SHEETS.map((name) => `${name}!A:Z`),
      }),
    }
  );

  const materialsNameMap = new Map<string, string>();
  for (const m of data.materials) {
    materialsNameMap.set(m.id, m.name);
  }

  const materialRows: (string | number)[][] = [
    [
      'id',
      'نام ماده اولیه / هزینه',
      'دسته‌بندی',
      'واحد',
      'مقدار بسته',
      'قیمت خرید (تومان)',
      'قیمت واحد (تومان)',
      'نمونه',
    ],
    ...data.materials.map((m) => [
      m.id,
      m.name,
      m.category,
      m.unit,
      m.packageSize,
      Math.round(m.packagePrice),
      Math.round(getMaterialUnitPrice(m)),
      m.isSample ? '1' : '0',
    ]),
  ];

  const recipeRows: (string | number)[][] = [
    [
      'id',
      'نام محصول / دستور',
      'خروجی پایه (کیلوگرم)',
      'درصد اختصاصی',
      'سربار اختصاصی (%)',
      'سود اختصاصی (%)',
      'تاریخ ویرایش',
      'نمونه',
    ],
    ...data.recipes.map((r) => [
      r.id,
      r.name,
      r.baseYieldKg,
      r.overrideMargins ? '1' : '0',
      typeof r.customOverheadPercent === 'number' ? r.customOverheadPercent : '',
      typeof r.customProfitPercent === 'number' ? r.customProfitPercent : '',
      r.updatedAt,
      r.isSample ? '1' : '0',
    ]),
  ];

  const recipeItemRows: (string | number)[][] = [
    [
      'recipe_id',
      'نام محصول',
      'بخش',
      'line_id',
      'material_id',
      'نام ماده اولیه',
      'مقدار',
    ],
  ];

  for (const r of data.recipes) {
    for (const ing of r.ingredients) {
      recipeItemRows.push([
        r.id,
        r.name,
        'ingredient',
        ing.id,
        ing.materialId,
        materialsNameMap.get(ing.materialId) || '',
        ing.quantity,
      ]);
    }
    for (const cost of r.additionalCosts) {
      recipeItemRows.push([
        r.id,
        r.name,
        'additional_cost',
        cost.id,
        cost.materialId,
        materialsNameMap.get(cost.materialId) || '',
        cost.quantity,
      ]);
    }
  }

  const nowIso = new Date().toISOString();
  const settingsRows: (string | number)[][] = [
    ['کلید', 'مقدار', 'توضیح'],
    ['overheadPercent', data.settings.overheadPercent, 'درصد سربار و استهلاک پیش‌فرض'],
    ['profitPercent', data.settings.profitPercent, 'درصد سود پیش‌فرض'],
    ['pricingMode', data.settings.pricingMode, 'فرمول قیمت‌گذاری (markup یا margin)'],
    ['version', data.version, 'نسخه ساختار دیتابیس'],
    ['lastSyncedAt', nowIso, 'زمان آخرین همگام‌سازی'],
  ];

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${SHEET_MATERIALS}!A1`, values: materialRows },
          { range: `${SHEET_RECIPES}!A1`, values: recipeRows },
          { range: `${SHEET_RECIPE_ITEMS}!A1`, values: recipeItemRows },
          { range: `${SHEET_SETTINGS}!A1`, values: settingsRows },
        ],
      }),
    }
  );

  return {
    spreadsheetId: info.spreadsheetId,
    title: info.title,
    spreadsheetUrl: info.spreadsheetUrl,
    lastSyncedAt: nowIso,
  };
}

function parseSheetNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٫/]/g, '.')
      .replace(/[٬,،\s]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/**
 * Reads all 4 database tabs from the user's Google Sheet and reconstructs
 * a validated WorkshopData object.
 */
export async function readWorkshopDataFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<{ data: WorkshopData; meta: LinkedSheetMeta }> {
  const info = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const missingTabs = REQUIRED_SHEETS.filter(
    (name) => !info.sheetTitles.includes(name)
  );

  if (missingTabs.length === REQUIRED_SHEETS.length) {
    throw new SheetsApiError(
      'این فایل گوگل شیت هنوز ساختار دیتابیس نوشین‌پز را ندارد. ابتدا روی «ذخیره در گوگل شیت» بزنید تا تب‌های لازم ساخته شوند.',
      400
    );
  }

  const existingRanges = REQUIRED_SHEETS.filter((name) =>
    info.sheetTitles.includes(name)
  ).map((name) => `ranges=${encodeURIComponent(`${name}!A:Z`)}`);

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchGet?${existingRanges.join('&')}&valueRenderOption=UNFORMATTED_VALUE`;

  const res = await googleFetch<{
    valueRanges?: { range?: string; values?: unknown[][] }[];
  }>(url, accessToken);

  const bySheet = new Map<string, unknown[][]>();
  for (const vr of res.valueRanges || []) {
    const rawRange = vr.range || '';
    const sheetTitle = rawRange.split('!')[0].replace(/^'|'$/g, '');
    bySheet.set(sheetTitle, vr.values || []);
  }

  // 1. Parse Materials
  const rawMaterialRows = (bySheet.get(SHEET_MATERIALS) || []).slice(1);
  const materials: MaterialItem[] = [];
  for (const row of rawMaterialRows) {
    const id = String(row[0] ?? '').trim();
    const name = String(row[1] ?? '').trim();
    if (!id || !name) continue;
    const rawCat = String(row[2] ?? '').trim() as MaterialCategory;
    const rawUnit = String(row[3] ?? '').trim() as UnitType;
    const packageSize = parseSheetNumber(row[4], 1);
    const packagePrice = parseSheetNumber(row[5], 0);
    const isSample = String(row[7] ?? '0').trim() === '1';

    materials.push({
      id,
      name,
      category: VALID_CATEGORIES.includes(rawCat) ? rawCat : 'raw_material',
      unit: VALID_UNITS.includes(rawUnit) ? rawUnit : 'kg',
      packageSize: packageSize > 0 ? packageSize : 1,
      packagePrice: Math.max(0, packagePrice),
      isSample,
    });
  }

  // 2. Parse Recipe Line Items grouped by recipeId
  const rawLineRows = (bySheet.get(SHEET_RECIPE_ITEMS) || []).slice(1);
  const ingredientsByRecipe = new Map<string, RecipeLineItem[]>();
  const costsByRecipe = new Map<string, RecipeLineItem[]>();

  for (const row of rawLineRows) {
    const recipeId = String(row[0] ?? '').trim();
    const section = String(row[2] ?? '').trim();
    const lineId = String(row[3] ?? '').trim();
    const materialId = String(row[4] ?? '').trim();
    const quantity = parseSheetNumber(row[6], 0);
    if (!recipeId || !materialId) continue;

    const line: RecipeLineItem = {
      id: lineId || `line_${Math.random().toString(36).slice(2, 8)}`,
      materialId,
      quantity: Math.max(0, quantity),
    };

    if (section === 'additional_cost') {
      const arr = costsByRecipe.get(recipeId) || [];
      arr.push(line);
      costsByRecipe.set(recipeId, arr);
    } else {
      const arr = ingredientsByRecipe.get(recipeId) || [];
      arr.push(line);
      ingredientsByRecipe.set(recipeId, arr);
    }
  }

  // 3. Parse Recipes
  const rawRecipeRows = (bySheet.get(SHEET_RECIPES) || []).slice(1);
  const recipes: Recipe[] = [];
  for (const row of rawRecipeRows) {
    const id = String(row[0] ?? '').trim();
    const name = String(row[1] ?? '').trim();
    if (!id || !name) continue;
    const baseYieldKg = parseSheetNumber(row[2], 1);
    const overrideMargins = String(row[3] ?? '0').trim() === '1';
    const customOverheadRaw = row[4];
    const customProfitRaw = row[5];
    const updatedAt =
      typeof row[6] === 'string' && row[6].trim()
        ? row[6].trim()
        : new Date().toISOString();
    const isSample = String(row[7] ?? '0').trim() === '1';

    recipes.push({
      id,
      name,
      baseYieldKg: baseYieldKg > 0 ? baseYieldKg : 1,
      ingredients: ingredientsByRecipe.get(id) || [],
      additionalCosts: costsByRecipe.get(id) || [],
      overrideMargins,
      customOverheadPercent:
        customOverheadRaw !== undefined && String(customOverheadRaw).trim() !== ''
          ? Math.max(0, parseSheetNumber(customOverheadRaw, DEFAULT_SETTINGS.overheadPercent))
          : undefined,
      customProfitPercent:
        customProfitRaw !== undefined && String(customProfitRaw).trim() !== ''
          ? Math.max(0, parseSheetNumber(customProfitRaw, DEFAULT_SETTINGS.profitPercent))
          : undefined,
      updatedAt,
      isSample,
    });
  }

  // 4. Parse Settings
  const rawSettingsRows = (bySheet.get(SHEET_SETTINGS) || []).slice(1);
  const settingsMap = new Map<string, unknown>();
  for (const row of rawSettingsRows) {
    const key = String(row[0] ?? '').trim();
    if (key) settingsMap.set(key, row[1]);
  }

  const overheadPercent = Math.max(
    0,
    parseSheetNumber(
      settingsMap.get('overheadPercent'),
      DEFAULT_SETTINGS.overheadPercent
    )
  );
  const profitPercent = Math.max(
    0,
    parseSheetNumber(
      settingsMap.get('profitPercent'),
      DEFAULT_SETTINGS.profitPercent
    )
  );
  const rawMode = String(settingsMap.get('pricingMode') ?? '').trim() as PricingMode;
  const pricingMode = VALID_PRICING_MODES.includes(rawMode)
    ? rawMode
    : DEFAULT_SETTINGS.pricingMode;

  const lastSyncedAt = new Date().toISOString();

  return {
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
    meta: {
      spreadsheetId: info.spreadsheetId,
      title: info.title,
      spreadsheetUrl: info.spreadsheetUrl,
      lastSyncedAt,
    },
  };
}
