/**
 * Persian (fa-IR) locale formatting, numeral conversion, and kitchen-scale
 * unit presentation helpers.
 *
 * Conventions:
 * - All displayed digits use Persian numerals (`۰-۹`) with `٬` thousands and `٫` decimals.
 * - All input parsers accept Persian, Arabic-Indic, and Latin digits interchangeably.
 */

import type { MaterialCategory, UnitType } from '../types';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Persian display labels for every supported measurement unit. */
export const UNIT_LABELS: Record<UnitType, string> = {
  kg: 'کیلوگرم',
  g: 'گرم',
  m: 'متر',
  count: 'عدد',
  hour: 'ساعت',
};

/** Ordered unit choices for `<select>` controls. */
export const UNIT_OPTIONS: { value: UnitType; label: string }[] = [
  { value: 'kg', label: 'کیلوگرم' },
  { value: 'g', label: 'گرم' },
  { value: 'm', label: 'متر' },
  { value: 'count', label: 'عدد' },
  { value: 'hour', label: 'ساعت' },
];

/** Persian display labels for raw ingredients vs. side production costs. */
export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  raw_material: 'مواد اولیه',
  production_cost: 'بسته‌بندی و دستمزد',
};

/** Replaces ASCII digits (`0-9`) with Persian digits (`۰-۹`). */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * Normalizes Persian (`۰-۹`), Arabic (`٠-٩`), and localized separators (`٫`, `/`, `٬`)
 * into a clean ASCII numeric string safe for `Number(...)`.
 */
export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫/]/g, '.')
    .replace(/[٬,،\s]/g, '');
}

/** Parses user-entered Persian or Latin numeric text into a finite number (defaults to 0). */
export function parseNumericInput(raw: string): number {
  const normalized = toEnglishDigits(raw.trim());
  if (!normalized || normalized === '.' || normalized === '-') {
    return 0;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Formats an integer value with Persian digits and `٬` thousand separators. */
export function formatPersianInteger(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '−' : '';
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return `${sign}${toPersianDigits(absFormatted)}`;
}

/** Formats a Toman currency value (e.g., `۲۴۰٬۰۰۰ تومان`). */
export function formatToman(amount: number, includeCurrency = true): string {
  const formatted = formatPersianInteger(amount);
  return includeCurrency ? `${formatted} تومان` : formatted;
}

/** Formats a decimal number up to `maxDecimals` places using Persian numerals. */
export function formatPersianNumber(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '۰';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(value * factor) / factor;
  const sign = rounded < 0 ? '−' : '';
  const [intPart, decPart] = Math.abs(rounded).toString().split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  if (!decPart) {
    return `${sign}${toPersianDigits(formattedInt)}`;
  }
  return `${sign}${toPersianDigits(formattedInt)}٫${toPersianDigits(decPart)}`;
}

/** Formats a number with exact fixed decimal places in Persian numerals (e.g., `۱٫۲۰۰`). */
export function formatFixedPersian(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '۰';
  const sign = value < 0 ? '−' : '';
  const fixed = Math.abs(value).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return decPart
    ? `${sign}${toPersianDigits(formattedInt)}٫${toPersianDigits(decPart)}`
    : `${sign}${toPersianDigits(formattedInt)}`;
}

/** Formats a percentage with Persian numerals and `%` sign (`۲۰٪`). */
export function formatPercent(value: number): string {
  return `${formatPersianNumber(value, 1)}٪`;
}

export interface FormattedQuantity {
  primary: string;
  secondary?: string;
}

/**
 * Formats scaled production amounts clearly for a workshop kitchen scale:
 * - Kilograms < 1 kg automatically highlight exact grams (e.g., ۳۵۰ گرم) with kg decimal as subtle helper
 * - Kilograms >= 1 kg display 3 decimals (e.g., ۱٫۲۰۰ کیلوگرم)
 * - Grams >= 1000 g also show kg equivalent
 * - Hours < 1 hr also show minutes equivalent
 */
export function formatScaledQuantity(
  amount: number,
  unit: UnitType
): FormattedQuantity {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { primary: `۰ ${UNIT_LABELS[unit]}` };
  }

  if (unit === 'kg') {
    if (amount < 1) {
      const grams = amount * 1000;
      const gramsText =
        grams < 10
          ? formatPersianNumber(grams, 1)
          : formatPersianNumber(Math.round(grams), 0);
      return {
        primary: `${gramsText} گرم`,
        secondary: `${formatFixedPersian(amount, 3)} کیلوگرم`,
      };
    }
    return {
      primary: `${formatFixedPersian(amount, 3)} کیلوگرم`,
    };
  }

  if (unit === 'g') {
    if (amount >= 1000) {
      return {
        primary: `${formatPersianNumber(Math.round(amount), 0)} گرم`,
        secondary: `${formatFixedPersian(amount / 1000, 3)} کیلوگرم`,
      };
    }
    return {
      primary: `${formatPersianNumber(amount, amount < 10 ? 1 : 0)} گرم`,
    };
  }

  if (unit === 'hour') {
    if (amount < 1) {
      const minutes = Math.round(amount * 60);
      return {
        primary: `${formatPersianNumber(amount, 2)} ساعت`,
        secondary: `${formatPersianInteger(minutes)} دقیقه`,
      };
    }
    return {
      primary: `${formatPersianNumber(amount, 2)} ساعت`,
    };
  }

  return {
    primary: `${formatPersianNumber(amount, 2)} ${UNIT_LABELS[unit]}`,
  };
}

/** Formats an ISO timestamp into Persian Jalali calendar date (`YYYY/MM/DD`). */
export function formatPersianDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

/** Generates a lightweight client-side unique identifier with a domain prefix. */
export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
