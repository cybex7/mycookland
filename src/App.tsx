/**
 * @file Root application shell and central state container for Nooshinpaz (نوشین‌پز).
 *
 * Owns the canonical `WorkshopData` React state, syncs every mutation immediately
 * to `localStorage`, coordinates navigation across the 4 primary tabs
 * (`calculator`, `recipes`, `materials`, `settings`), manages the first-launch
 * welcome guide modal, and renders the non-blocking toast stack and offline banner.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ClipboardList,
  Download,
  Info,
  Package,
  Settings,
  X,
} from 'lucide-react';
import { MaterialsTab } from './components/MaterialsTab';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductionCalculator } from './components/ProductionCalculator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecipesTab } from './components/RecipesTab';
import { SettingsTab } from './components/SettingsTab';
import { WelcomeGuideModal } from './components/WelcomeGuideModal';
import { createInitialWorkshopData } from './data/sampleData';
import { usePWAInstall } from './hooks/usePWAInstall';
import type {
  GlobalSettings,
  MaterialItem,
  Recipe,
  TabId,
  ToastMessage,
  WorkshopData,
} from './types';
import { exportWorkshopJson } from './utils/export';
import { createId } from './utils/format';
import { loadWorkshopData, saveWorkshopData } from './utils/storage';

/** Top-level navigation definition shared between the desktop header and mobile bottom bar. */
const NAV_TABS: {
  id: TabId;
  label: string;
  mobileLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'calculator',
    label: 'ماشین‌حساب تولید',
    mobileLabel: 'تولید',
    icon: Calculator,
  },
  {
    id: 'recipes',
    label: 'دستور پخت‌ها',
    mobileLabel: 'دستورها',
    icon: ClipboardList,
  },
  {
    id: 'materials',
    label: 'مواد اولیه',
    mobileLabel: 'مواد اولیه',
    icon: Package,
  },
  {
    id: 'settings',
    label: 'تنظیمات',
    mobileLabel: 'تنظیمات',
    icon: Settings,
  },
];

/** localStorage flag marking whether the user has dismissed the initial onboarding guide. */
const GUIDE_SEEN_KEY = 'nooshinpaz_welcome_guide_seen_v1';

/**
 * Top-level SPA component orchestrating local persistence, tab routing,
 * CRUD callbacks, PWA install button placement, and toast feedback.
 */
export default function App() {
  const [data, setData] = useState<WorkshopData>(() => loadWorkshopData());
  const [activeTab, setActiveTab] = useState<TabId>('calculator');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    () => loadWorkshopData().recipes[0]?.id || ''
  );
  const [targetYieldKg, setTargetYieldKg] = useState<number>(1.2);
  // Hand-off flag so "Create first recipe" from the Calculator opens RecipesTab directly in draft mode
  const [startNewRecipeOnTab, setStartNewRecipeOnTab] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showWelcomeGuide, setShowWelcomeGuide] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUIDE_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const handleCloseGuide = useCallback(() => {
    setShowWelcomeGuide(false);
    try {
      window.localStorage.setItem(GUIDE_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const { isInstallable, isIOS, isInstalled } = usePWAInstall();

  // Persist every state change reliably to localStorage
  useEffect(() => {
    saveWorkshopData(data);
  }, [data]);

  // Keep selectedRecipeId synced if recipes list changes
  useEffect(() => {
    if (data.recipes.length === 0) {
      if (selectedRecipeId !== '') setSelectedRecipeId('');
      return;
    }
    const exists = data.recipes.some((r) => r.id === selectedRecipeId);
    if (!exists) {
      setSelectedRecipeId(data.recipes[0].id);
    }
  }, [data.recipes, selectedRecipeId]);

  const notify = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hasSampleData = useMemo(
    () =>
      data.materials.some((m) => m.isSample) ||
      data.recipes.some((r) => r.isSample),
    [data.materials, data.recipes]
  );

  // ================= MATERIAL HANDLERS =================
  const handleAddMaterial = useCallback(
    (item: MaterialItem) => {
      setData((prev) => ({
        ...prev,
        materials: [item, ...prev.materials],
      }));
      notify(`«${item.name}» به بانک مواد اولیه اضافه شد.`);
    },
    [notify]
  );

  const handleUpdateMaterial = useCallback(
    (id: string, patch: Partial<MaterialItem>) => {
      setData((prev) => ({
        ...prev,
        materials: prev.materials.map((m) =>
          m.id === id ? { ...m, ...patch } : m
        ),
      }));
    },
    []
  );

  const handleDeleteMaterial = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== id),
      }));
      notify('آیتم از بانک مواد اولیه حذف شد.', 'info');
    },
    [notify]
  );

  const handleClearSampleData = useCallback(() => {
    setData((prev) => ({
      ...prev,
      materials: prev.materials.filter((m) => !m.isSample),
      recipes: prev.recipes.filter((r) => !r.isSample),
    }));
    notify('داده‌های نمونه کارگاه با موفقیت پاک شدند.', 'info');
  }, [notify]);

  // ================= RECIPE HANDLERS =================
  const handleSaveRecipe = useCallback(
    (recipe: Recipe, isNew: boolean) => {
      setData((prev) => ({
        ...prev,
        recipes: isNew
          ? [recipe, ...prev.recipes]
          : prev.recipes.map((r) => (r.id === recipe.id ? recipe : r)),
      }));
      if (isNew) {
        setSelectedRecipeId(recipe.id);
      }
      notify(
        isNew
          ? `دستور پخت «${recipe.name}» ثبت شد.`
          : `تغییرات دستور پخت «${recipe.name}» ذخیره شد.`
      );
    },
    [notify]
  );

  const handleDuplicateRecipe = useCallback(
    (recipe: Recipe) => {
      const copy: Recipe = {
        ...recipe,
        id: createId('rec'),
        name: `${recipe.name} (کپی)`,
        ingredients: recipe.ingredients.map((i) => ({
          ...i,
          id: createId('ing'),
        })),
        additionalCosts: recipe.additionalCosts.map((c) => ({
          ...c,
          id: createId('cost'),
        })),
        updatedAt: new Date().toISOString(),
        isSample: false,
      };
      setData((prev) => ({
        ...prev,
        recipes: [copy, ...prev.recipes],
      }));
      notify(`کپی از «${recipe.name}» ساخته شد.`);
    },
    [notify]
  );

  const handleDeleteRecipe = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        recipes: prev.recipes.filter((r) => r.id !== id),
      }));
      notify('دستور پخت حذف شد.', 'info');
    },
    [notify]
  );

  const handleOpenInCalculator = useCallback((recipeId: string) => {
    setSelectedRecipeId(recipeId);
    setActiveTab('calculator');
  }, []);

  // ================= SETTINGS & BACKUP HANDLERS =================
  const handleUpdateSettings = useCallback((patch: Partial<GlobalSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleImportBackup = useCallback(
    (restored: WorkshopData) => {
      setData(restored);
      setSelectedRecipeId(restored.recipes[0]?.id || '');
      notify('فایل پشتیبان با موفقیت بازیابی شد.');
    },
    [notify]
  );

  const handleResetToSampleData = useCallback(() => {
    const fresh = createInitialWorkshopData();
    setData(fresh);
    setSelectedRecipeId(fresh.recipes[0]?.id || '');
    setTargetYieldKg(1.2);
    notify('داده‌های نمونه کارگاه بازگردانی شدند.', 'info');
  }, [notify]);

  const showInstallControl = !isInstalled && (isInstallable || isIOS);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop & Mobile Top Bar (strict 3-zone contract) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[54px] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 md:h-16 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className="text-base font-bold tracking-tight text-slate-900 transition-colors hover:text-emerald-700 whitespace-nowrap shrink-0 md:text-lg"
          >
            نوشین‌پز
          </button>

          {/* Zone 2: 4 Clean Single-Line Navigation Links (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="ناوبری اصلی"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-emerald-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Contextual Action */}
          <div className="flex items-center shrink-0">
            {showInstallControl ? (
              <PWAInstallButton compact={true} />
            ) : (
              <button
                type="button"
                onClick={() => {
                  exportWorkshopJson(data);
                  notify('فایل پشتیبان کارگاه (JSON) دانلود شد.', 'success');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-emerald-700" />
                <span>پشتیبان JSON</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl px-4 pt-5 pb-24 sm:px-6 md:pt-7 md:pb-12">
        {activeTab === 'calculator' && (
          <ProductionCalculator
            recipes={data.recipes}
            materials={data.materials}
            settings={data.settings}
            selectedRecipeId={selectedRecipeId}
            onSelectRecipe={setSelectedRecipeId}
            targetYieldKg={targetYieldKg}
            onChangeTargetYield={setTargetYieldKg}
            onCreateRecipeShortcut={() => {
              setStartNewRecipeOnTab(true);
              setActiveTab('recipes');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'recipes' && (
          <RecipesTab
            recipes={data.recipes}
            materials={data.materials}
            settings={data.settings}
            startInNewMode={startNewRecipeOnTab}
            onConsumeStartNewMode={() => setStartNewRecipeOnTab(false)}
            onSaveRecipe={handleSaveRecipe}
            onDuplicateRecipe={handleDuplicateRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onOpenInCalculator={handleOpenInCalculator}
            onGoToMaterials={() => setActiveTab('materials')}
            onNotify={notify}
          />
        )}

        {activeTab === 'materials' && (
          <MaterialsTab
            materials={data.materials}
            recipes={data.recipes}
            hasSampleData={hasSampleData}
            onAddMaterial={handleAddMaterial}
            onUpdateMaterial={handleUpdateMaterial}
            onDeleteMaterial={handleDeleteMaterial}
            onClearSampleData={handleClearSampleData}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            data={data}
            onUpdateSettings={handleUpdateSettings}
            onImportBackup={handleImportBackup}
            onResetToSampleData={handleResetToSampleData}
            onOpenGuide={() => setShowWelcomeGuide(true)}
            onNotify={notify}
          />
        )}
      </main>

      {/* Welcome & Multi-Page Feature Walkthrough Modal */}
      <WelcomeGuideModal open={showWelcomeGuide} onClose={handleCloseGuide} />

      {/* Mobile Fixed Bottom Navigation Bar (44px+ touch targets, <= 15% mobile sticky cap) */}
      <nav
        aria-label="منوی پایین موبایل"
        className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid h-16 grid-cols-4 items-center">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors ${
                  isActive
                    ? 'text-emerald-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {tab.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-intrusive Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-20 left-4 z-50 flex flex-col gap-2 md:bottom-5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-md ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : toast.type === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : toast.type === 'info'
                      ? 'border-slate-200 bg-white text-slate-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-slate-500" />
              )}
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="بستن پیام"
                className="mr-1 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
}
