# AGENTS.md — AI Engineering Guide for Nooshinpaz (نوشین‌پز)

This document is the authoritative architectural and behavioral specification for AI coding agents (Cursor, Claude Code, Codex, Gemini, Copilot, Windsurf) and human contributors extending **نوشین‌پز (Nooshinpaz)**. Read this file completely before modifying code.

---

## 1. Product Summary & Domain Context

**نوشین‌پز** is a client-side, offline-first, Persian (`dir="rtl"`, `lang="fa"`) Progressive Web App built for a **protein & cold cuts production workshop** (سوسیس، کالباس و فرآورده‌های پروتئینی).

Core capabilities:
1. **Production Calculator (`ProductionCalculator.tsx`)**: Scales any saved recipe to an arbitrary target weight (`targetYieldKg`), formats `< 1 kg` values into grams for kitchen scales, computes full batch and per-kg financials, and supports a switchable **Staff Prep Sheet (no prices)** vs. **Full Financial Sheet (with prices)** for copy, print, and UTF-8 BOM CSV export.
2. **Recipes & Formulations (`RecipesTab.tsx`)**: Table-based builder with mandatory `baseYieldKg`, Section A (`ingredients`), Section B (`additionalCosts`), optional per-recipe overhead/profit overrides, and a live pricing summary footer.
3. **Raw Materials & Costs Database (`MaterialsTab.tsx`)**: Inline-editable spreadsheet storing package sizes & purchase prices, normalizing to unit price (`packagePrice / packageSize`), with instant zero-staleness propagation to all recipes.
4. **Global Settings, Local Backup & Personal Google Sheets DB (`SettingsTab.tsx`, `GoogleSheetsSyncCard.tsx`)**: Configures global overhead %, profit %, Markup/Margin formula mode, JSON backup/restore, Persian Excel CSV export, and per-user personal **Google Sheets** database synchronization.
5. **Welcome Walkthrough (`WelcomeGuideModal.tsx`)**: Multi-page Persian onboarding modal shown on first visit (`nooshinpaz_welcome_guide_seen_v1`), reopenable anytime from Settings.

---

## 2. Tech Stack & Commands

| Layer | Technology |
| :--- | :--- |
| Framework | React 19 + TypeScript + Vite 8 |
| Styling | Tailwind CSS v4 (`@import "tailwindcss";`) + Google Font `Vazirmatn` |
| Icons | `lucide-react` |
| Persistence (Local) | Versioned `localStorage` (`nooshinpaz_workshop_data_v1`) |
| Persistence (Cloud) | Per-user Google Sheets via Firebase Auth (Client-Side OAuth) + Sheets API v4 + Drive API v3 (`drive.file`) |
| Offline / Hosting | Native PWA (`public/manifest.json`, `public/sw.js`) deployed to GitHub Pages via `.github/workflows/deploy.yml` |

### Verification Commands (Run Before Finishing Any Change)
```bash
npm run lint   # Strict TypeScript type check (tsc --noEmit)
npm run build  # Full Vite production bundle into dist/
```

---

## 3. Architecture & Data Flow

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           PERSISTENCE LAYER                                │
│  localStorage (src/utils/storage.ts)   ◄──►   Google Sheets 4-Tab DB       │
│  Always active offline                        (src/services/googleSheetsDb)│
│  JSON Export/Import & UTF-8 BOM CSV           Auth: src/services/googleAuth│
└───────────────────────────────┬────────────────────────────────────────────┘
                                │
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                   ROOT STATE (src/App.tsx)                                 │
│  data: WorkshopData { version, materials[], recipes[], settings }          │
│  activeTab: 'calculator' | 'recipes' | 'materials' | 'settings'            │
│  selectedRecipeId, targetYieldKg, showWelcomeGuide, toasts[]               │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┬────────────────┐
        ▼                       ▼                       ▼                ▼
ProductionCalculator       RecipesTab             MaterialsTab      SettingsTab
(Tab 1 — Home)             (Tab 2)                (Tab 3)           (Tab 4)
                                                                      └── GoogleSheetsSyncCard
```

### Module Responsibility Map
- `src/types.ts`: Single source of truth for all domain types (`MaterialItem`, `Recipe`, `RecipeLineItem`, `GlobalSettings`, `WorkshopData`, `ProductionCalculation`).
- `src/data/sampleData.ts`: `DEFAULT_SETTINGS` (`overheadPercent: 20`, `profitPercent: 25`, `pricingMode: 'markup'`) and realistic protein-workshop sample data (`isSample: true`).
- `src/utils/calculations.ts`: Pure math functions (`getMaterialUnitPrice`, `buildMaterialsMap`, `calculateProduction`). Never duplicate pricing math inside React components.
- `src/utils/format.ts`: Persian digit conversion (`۰–۹`), bidirectional input parsing (Persian/Arabic/Latin digits), Toman currency formatting, and smart kitchen quantity scaling (`formatScaledQuantity`).
- `src/utils/storage.ts`: `localStorage` load/save, version migration (`v1 → v2`), and strict runtime schema validation (`validateWorkshopData`) used for both `localStorage` and JSON backup imports.
- `src/utils/export.ts`: RTL clipboard prep list generator, JSON download, and UTF-8 BOM (`\uFEFF`) CSV exporters.
- `src/services/googleAuth.ts`: Firebase Google sign-in and **strictly in-memory** OAuth access token management.
- `src/services/googleSheetsDb.ts`: Google Drive auto-discovery (`drive.file`), spreadsheet metadata inspection, 4-tab RTL schema creation, batch write, and batch read/reconstruct.
- `src/components/NumericInput.tsx`: Reusable Persian-aware numeric input accepting both Persian and Latin digits while preserving LTR decimal order (`dir="ltr" text-right tabular-nums`).
- `src/components/ConfirmDialog.tsx`: Accessible modal replacement for `window.confirm` / `window.alert`.
- `src/hooks/usePWAInstall.ts` & `src/hooks/useOnlineStatus.ts`: Installability detection (Chromium + iOS Safari) and connectivity tracking.

---

## 4. Non-Negotiable Domain & Engineering Invariants

AI agents **MUST NOT** violate any of the following invariants when making changes:

### A. Single Source of Truth for Material Prices (No Stale Snapshots)
- `RecipeLineItem` stores **only** `{ id, materialId, quantity }`.
- **NEVER** store `unitPrice` or `totalCost` inside `Recipe` or `RecipeLineItem`.
- All costs MUST be computed dynamically via `calculateProduction()` using the live `materialsMap`. Updating a material in Tab 3 must immediately reflect in Tabs 1 and 2 without synchronization scripts.

### B. Pricing Formulas & Edge-Case Guards (`src/utils/calculations.ts`)
- `unitPrice = packageSize > 0 ? packagePrice / packageSize : 0`
- `scaleFactor = targetYieldKg / recipe.baseYieldKg`
- `directCost = rawMaterialsCost + additionalCostsTotal`
- `overheadCost = directCost * (overheadPercent / 100)`
- `totalBatchCost = directCost + overheadCost`
- `costPerKg = totalBatchCost / targetYieldKg`
- **Default mode is `'markup'`** (requested by owner for direct-to-consumer sales):
  - **Markup**: `sellingPricePerKg = costPerKg * (1 + profitPercent / 100)`
  - **Margin**: `sellingPricePerKg = costPerKg / (1 - min(profitPercent, 95) / 100)`
- Always clamp Margin profit percentage strictly `< 100%` (max `95%`) to prevent division-by-zero or negative prices.

### C. Persian RTL, Numerals & Kitchen Table Layout
- Entire UI is Persian (`lang="fa"`, `dir="rtl"`) with Google Font **Vazirmatn**.
- All displayed numbers, currencies, percentages, and quantities MUST use Persian digits (`۰–۹`) with `tabular-nums`.
- Numeric inputs (`NumericInput.tsx`) MUST accept Persian (`۰–۹`), Arabic (`٠–٩`), and English (`0–9`) digits and normalize decimal separators (`٫`, `/`, `.`), while keeping `dir="ltr"` inside the `<input>` so decimal numbers never invert visually.
- **Compact Column 2 Rule**: Across all tables (`ProductionCalculator`, `RecipesTab`, `MaterialsTab`), keep the 2nd column (material/product name) intentionally narrow (`~118px–195px`) with multi-line wrapping (`whitespace-normal break-words leading-snug`, or 2-line textarea/select wrapper) so quantities and prices stay visible right next to material names on mobile screens.
- Never use `window.alert`, `window.confirm`, or `window.open` (breaks iframe & mobile PWA ergonomics). Use `ConfirmDialog`, toasts, or `<a target="_blank" rel="noopener noreferrer">`.

### D. Google Sheets Database & OAuth Security Rules
- **Scopes** (`src/services/googleAuth.ts`):
  - `https://www.googleapis.com/auth/spreadsheets`
  - `https://www.googleapis.com/auth/drive.file`
  - Follow least-privilege: do **NOT** expand to broad `drive` scope unless explicitly required.
- **Token Security**: Keep the Google OAuth `accessToken` **strictly in memory** (`cachedAccessToken` in `googleAuth.ts`). **NEVER** persist OAuth access tokens to `localStorage` or `sessionStorage`. Only non-sensitive sheet metadata (`spreadsheetId`, `title`, `spreadsheetUrl`, `lastSyncedAt`) may be saved in `localStorage`.
- **Mandatory Confirmation Before Mutations**: Every operation that creates, writes, overwrites, or replaces user data via Google Sheets (`createWorkshopSpreadsheet`, `writeWorkshopDataToSheet`, `readWorkshopDataFromSheet`) MUST require explicit confirmation via `ConfirmDialog` first. Never silently overwrite a user's Google Sheet in the background.
- **Never Hardcode `"Sheet1"`**: Always query spreadsheet metadata first (`getSpreadsheetMetadata`) to verify tab names, and create missing required tabs via `batchUpdate` (`addSheet`).
- **4-Tab Relational Spreadsheet Schema**:
  1. `مواد_اولیه`: `[id, نام ماده اولیه / هزینه, دسته‌بندی, واحد, مقدار بسته, قیمت خرید (تومان), قیمت واحد (تومان), نمونه]`
  2. `دستور_پخت`: `[id, نام محصول / دستور, خروجی پایه (کیلوگرم), درصد اختصاصی, سربار اختصاصی (%), سود اختصاصی (%), تاریخ ویرایش, نمونه]`
  3. `اقلام_دستور`: `[recipe_id, نام محصول, بخش, line_id, material_id, نام ماده اولیه, مقدار]`
  4. `تنظیمات`: `[کلید, مقدار, توضیح]` (`overheadPercent`, `profitPercent`, `pricingMode`, `version`, `lastSyncedAt`)

### E. GitHub Pages & PWA Relative-Path Compatibility
- `vite.config.ts` MUST keep `base: './'`.
- **NEVER** introduce root-absolute paths (`/assets/...`, `/manifest.json`, `/sw.js`, `/icon.svg`). Always use relative `./...` paths so the app works under `https://<username>.github.io/<repo-name>/`.
- Navigation MUST stay state-based (`activeTab` in `App.tsx`) or hash-based — never `BrowserRouter`.
- Keep `public/.nojekyll` intact.
- Whenever modifying static PWA shell files or shipping breaking UI updates, bump `CACHE_NAME` in `public/sw.js` (e.g., `nooshinpaz-shell-v2` → `v3`) so installed PWAs refresh cleanly.
- Maintain valid PNG icons (`pwa-192x192.png`, `pwa-512x512.png`, padded `pwa-maskable-512x512.png`, `apple-touch-icon.png`) alongside `icon.svg`.

---

## 5. Extending the Application Safely (Recipes for AI Agents)

### Adding a New Unit Type (e.g., `liter` / `لیتر`)
1. Add the union member to `UnitType` in `src/types.ts`.
2. Add its Persian label to `UNIT_LABELS` and `UNIT_OPTIONS` in `src/utils/format.ts`, and optionally add smart sub-unit formatting (e.g., `< 1 L → ml`) inside `formatScaledQuantity`.
3. Add it to `VALID_UNITS` in both `src/utils/storage.ts` and `src/services/googleSheetsDb.ts`.

### Adding a New Field to `MaterialItem` or `Recipe`
1. Update `src/types.ts` (prefer optional fields with safe defaults for backward compatibility).
2. Update `validateWorkshopData` in `src/utils/storage.ts` so older `localStorage` states and JSON backups load cleanly.
3. Update `writeWorkshopDataToSheet` and `readWorkshopDataFromSheet` in `src/services/googleSheetsDb.ts` (append new columns to the end of existing sheet headers to preserve backward compatibility with existing user sheets).
4. Update CSV export in `src/utils/export.ts` if relevant.

### Modifying Global Settings or Migrations
- If changing a default setting for existing users, increment `version` in `src/data/sampleData.ts` and handle the one-time upgrade inside `loadWorkshopData()` in `src/utils/storage.ts` without discarding user-created materials or recipes.

### Styling & Design Rules
- Crisp accounting ledger palette: `#FFFFFF` / `#F8FAFC` surfaces, `#E2E8F0` hairline borders, `#0F172A` ink, `#059669` emerald primary/profit accent.
- Avoid pill badges around static metadata; use quiet inline text separated by `·`.
- Avoid nesting bordered cards inside bordered cards; use hairline dividers and whitespace.
- Preserve `@media print` classes (`.no-print`, `.print-only`, `.print-card`) so kitchen prep sheets print cleanly in black & white.
- Keep mobile touch targets `>= 44px` and bottom navigation height within safe mobile viewport limits (`pb-safe`).

---

## 6. Pre-Commit Checklist for Agents

Before finalizing any PR or task:
- [ ] Run `npm run lint` (`tsc --noEmit`) with zero errors.
- [ ] Run `npm run build` (`vite build`) and verify `dist/index.html` uses only relative `./` asset URLs.
- [ ] Verify no OAuth access token is ever persisted to `localStorage` or `sessionStorage`.
- [ ] Verify all Google Sheets write/create/pull operations trigger an explicit `ConfirmDialog`.
- [ ] Verify all displayed numbers use Persian numerals and `tabular-nums`, and all tables remain readable on 375px mobile viewports.
