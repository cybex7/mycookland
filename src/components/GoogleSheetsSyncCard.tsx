/**
 * @file Personal Google Sheets Cloud Database Card (`GoogleSheetsSyncCard`).
 *
 * Lets each user connect their own Google account via client-side Firebase Auth
 * (`spreadsheets` + `drive.file` scopes), auto-discover or create their personal
 * 4-tab Nooshinpaz spreadsheet, or link an existing spreadsheet by URL/ID.
 *
 * Security & UX invariants:
 * - OAuth access tokens remain strictly in memory (`googleAuth.ts`) and are never
 *   written to `localStorage`; HTTP 401 responses clear the token and prompt re-auth.
 * - Every mutating operation (`create`, `push` to Google Sheets, `pull` replacing
 *   local data) is gated behind an explicit `ConfirmDialog` (`pendingAction`).
 */

import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  FilePlus2,
  Link2,
  Loader2,
  LogOut,
  Unlink,
} from 'lucide-react';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../services/googleAuth';
import {
  createWorkshopSpreadsheet,
  DEFAULT_SPREADSHEET_TITLE,
  extractSpreadsheetId,
  findExistingWorkshopSheet,
  getSpreadsheetMetadata,
  loadLinkedSheetMeta,
  readWorkshopDataFromSheet,
  saveLinkedSheetMeta,
  SheetsApiError,
  writeWorkshopDataToSheet,
  type LinkedSheetMeta,
} from '../services/googleSheetsDb';
import type { WorkshopData } from '../types';
import { formatPersianDate, formatPersianNumber } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface GoogleSheetsSyncCardProps {
  data: WorkshopData;
  /** Replaces local workshop state with data validated and loaded from Google Sheets. */
  onReplaceDataFromSheet: (restored: WorkshopData) => void;
  onNotify: (text: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** Pending sheet action awaiting explicit user approval inside `ConfirmDialog`. */
type PendingAction =
  | { type: 'create' }
  | { type: 'push'; meta: LinkedSheetMeta }
  | { type: 'pull'; meta: LinkedSheetMeta }
  | null;

export const GoogleSheetsSyncCard: React.FC<GoogleSheetsSyncCardProps> = ({
  data,
  onReplaceDataFromSheet,
  onNotify,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [linkedSheet, setLinkedSheet] = useState<LinkedSheetMeta | null>(() =>
    loadLinkedSheetMeta()
  );
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [manualSheetInput, setManualSheetInput] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setNeedsAuth(true);
      }
    );
    return unsubscribe;
  }, []);

  const updateLinkedSheet = (meta: LinkedSheetMeta | null) => {
    setLinkedSheet(meta);
    saveLinkedSheetMeta(meta);
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof SheetsApiError && err.status === 401) {
      clearAccessToken();
      setNeedsAuth(true);
    }
    const msg =
      err instanceof Error
        ? err.message
        : 'خطایی در ارتباط با Google Sheets رخ داد.';
    setErrorMessage(msg);
    onNotify(msg, 'error');
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);
      onNotify('با موفقیت به حساب گوگل متصل شدید.', 'success');

      // Auto-discover existing Nooshinpaz database in user's Drive if not already linked
      const existingMeta = loadLinkedSheetMeta();
      if (!existingMeta) {
        setIsBusy(true);
        setBusyMessage('در حال جستجوی فایل دیتابیس قبلی در گوگل درایو شما...');
        try {
          const found = await findExistingWorkshopSheet(result.accessToken);
          if (found) {
            updateLinkedSheet(found);
            onNotify(
              `فایل دیتابیس «${found.title}» در گوگل درایو شما پیدا و متصل شد.`,
              'info'
            );
          }
        } catch {
          // Non-fatal: user can still create or link manually
        } finally {
          setIsBusy(false);
          setBusyMessage('');
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'پنجره ورود به حساب گوگل بسته شد.'
          : 'ورود با حساب گوگل انجام نشد. لطفاً دوباره تلاش کنید.';
      setErrorMessage(msg);
      onNotify(msg, 'warning');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setErrorMessage(null);
    onNotify('از حساب گوگل خارج شدید.', 'info');
  };

  const handleConnectManualSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMessage('لطفاً ابتدا با حساب گوگل وارد شوید.');
      return;
    }

    const id = extractSpreadsheetId(manualSheetInput);
    if (!id) {
      setErrorMessage(
        'لینک یا شناسه گوگل شیت معتبر نیست. لینک کامل صفحه Google Sheets را وارد کنید.'
      );
      return;
    }

    setIsBusy(true);
    setBusyMessage('در حال بررسی دسترسی به فایل گوگل شیت...');
    try {
      const info = await getSpreadsheetMetadata(id, token);
      updateLinkedSheet({
        spreadsheetId: info.spreadsheetId,
        title: info.title,
        spreadsheetUrl: info.spreadsheetUrl,
      });
      setManualSheetInput('');
      setShowLinkInput(false);
      onNotify(`فایل «${info.title}» با موفقیت متصل شد.`, 'success');
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
      setBusyMessage('');
    }
  };

  const executeConfirmedAction = async () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMessage('لطفاً ابتدا دوباره با حساب گوگل وارد شوید.');
      return;
    }

    setErrorMessage(null);
    setIsBusy(true);

    try {
      if (action.type === 'create') {
        setBusyMessage('در حال ساخت فایل دیتابیس جدید در Google Sheets شما...');
        const createdMeta = await createWorkshopSpreadsheet(data, token);
        updateLinkedSheet(createdMeta);
        onNotify(
          `فایل دیتابیس «${createdMeta.title}» در گوگل درایو شما ساخته و ذخیره شد.`,
          'success'
        );
      } else if (action.type === 'push') {
        setBusyMessage('در حال ذخیره اطلاعات کارگاه روی Google Sheets...');
        const updatedMeta = await writeWorkshopDataToSheet(
          action.meta.spreadsheetId,
          data,
          token
        );
        updateLinkedSheet(updatedMeta);
        onNotify('تمام مواد اولیه، دستور پخت‌ها و تنظیمات روی گوگل شیت ذخیره شد.', 'success');
      } else if (action.type === 'pull') {
        setBusyMessage('در حال خواندن اطلاعات از Google Sheets...');
        const result = await readWorkshopDataFromSheet(
          action.meta.spreadsheetId,
          token
        );
        updateLinkedSheet(result.meta);
        onReplaceDataFromSheet(result.data);
        onNotify(
          `اطلاعات با موفقیت از «${result.meta.title}» بارگذاری شد.`,
          'success'
        );
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
      setBusyMessage('');
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              دیتابیس شخصی روی Google Sheets
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              با اتصال به حساب گوگل خودتان، تمام مواد اولیه، دستور پخت‌ها و تنظیمات در یک فایل Google Sheets اختصاصی داخل گوگل درایو شما ذخیره و بین گوشی و کامپیوتر همگام می‌شود.
            </p>
          </div>
        </div>

        {!needsAuth && user && (
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <div className="text-left">
              <div className="font-semibold text-slate-800">
                {user.displayName || 'کاربر گوگل'}
              </div>
              {user.email && (
                <div className="text-[11px] text-slate-500" dir="ltr">
                  {user.email}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isBusy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {isBusy && (
        <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-900">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700 shrink-0" />
          <span>{busyMessage || 'در حال انجام عملیات...'}</span>
        </div>
      )}

      {/* State 1: Not authenticated (or token expired) — Official Google Sign-In button */}
      {needsAuth ? (
        <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
          <div className="text-xs leading-relaxed text-slate-600">
            {user
              ? 'برای همگام‌سازی مجدد با فایل Google Sheets خود، یک‌بار دیگر دسترسی حساب گوگل را تایید کنید.'
              : 'برای ساخت دیتابیس شخصی در گوگل درایو یا همگام‌سازی اطلاعات بین دستگاه‌ها، وارد حساب گوگل خود شوید.'}
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isLoggingIn}
            className="inline-flex min-h-[44px] items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isLoggingIn ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-600" />
            ) : (
              <svg
                className="h-5 w-5 shrink-0"
                viewBox="0 0 48 48"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
            )}
            <span>ورود با حساب گوگل</span>
          </button>
        </div>
      ) : linkedSheet ? (
        /* State 2: Authenticated + Linked Spreadsheet */
        <div className="mt-5 space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                فایل متصل: {linkedSheet.title}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span>۴ تب ساختاریافته (مواد اولیه، دستور پخت، اقلام و تنظیمات)</span>
                {linkedSheet.lastSyncedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      آخرین همگام‌سازی: {formatPersianDate(linkedSheet.lastSyncedAt)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={linkedSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 text-emerald-700" />
                <span>مشاهده در گوگل شیت</span>
              </a>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => updateLinkedSheet(null)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>قطع اتصال فایل</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                setPendingAction({ type: 'push', meta: linkedSheet })
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
            >
              <CloudUpload className="h-4 w-4" />
              <span>ذخیره در گوگل شیت (ارسال به دیتابیس)</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                setPendingAction({ type: 'pull', meta: linkedSheet })
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <CloudDownload className="h-4 w-4 text-emerald-700" />
              <span>بارگذاری از گوگل شیت (دریافت روی دستگاه)</span>
            </button>
          </div>
        </div>
      ) : (
        /* State 3: Authenticated, no linked sheet yet */
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setPendingAction({ type: 'create' })}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>ساخت فایل دیتابیس جدید در گوگل شیت من</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setShowLinkInput((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Link2 className="h-4 w-4" />
              <span>اتصال به لینک یک شیت موجود</span>
            </button>
          </div>

          {showLinkInput && (
            <form
              onSubmit={handleConnectManualSheet}
              className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row"
            >
              <input
                type="text"
                dir="ltr"
                value={manualSheetInput}
                onChange={(e) => setManualSheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                اتصال فایل
              </button>
            </form>
          )}
        </div>
      )}

      {/* Explicit Confirmation Dialogs for ALL mutating/destructive operations */}
      <ConfirmDialog
        open={pendingAction?.type === 'create'}
        title="ساخت دیتابیس جدید در Google Sheets"
        description={`یک فایل Google Sheets جدید با نام «${DEFAULT_SPREADSHEET_TITLE}» در گوگل درایو شما ساخته می‌شود و اطلاعات فعلی برنامه در ۴ تب منظم داخل آن ذخیره خواهد شد:`}
        details={[
          `مواد اولیه و هزینه‌ها: ${formatPersianNumber(data.materials.length, 0)} مورد`,
          `دستور پخت‌ها: ${formatPersianNumber(data.recipes.length, 0)} دستور`,
          'تب‌های ایجادشونده: مواد_اولیه، دستور_پخت، اقلام_دستور و تنظیمات',
        ]}
        confirmLabel="تایید و ساخت فایل شیت"
        variant="primary"
        onCancel={() => setPendingAction(null)}
        onConfirm={executeConfirmedAction}
      />

      <ConfirmDialog
        open={pendingAction?.type === 'push'}
        title="ذخیره و به‌روزرسانی Google Sheets"
        description={
          pendingAction?.type === 'push'
            ? `اطلاعات موجود در تب‌های دیتابیس فایل «${pendingAction.meta.title}» با داده‌های فعلی این دستگاه بازنویسی و به‌روزرسانی می‌شود:`
            : ''
        }
        details={[
          `تعداد مواد اولیه ارسالی: ${formatPersianNumber(data.materials.length, 0)} مورد`,
          `تعداد دستور پخت‌های ارسالی: ${formatPersianNumber(data.recipes.length, 0)} دستور`,
          'تنظیمات درصد سربار، سود و فرمول قیمت‌گذاری نیز همگام می‌شوند',
        ]}
        confirmLabel="تایید و ذخیره در گوگل شیت"
        variant="primary"
        onCancel={() => setPendingAction(null)}
        onConfirm={executeConfirmedAction}
      />

      <ConfirmDialog
        open={pendingAction?.type === 'pull'}
        title="بارگذاری اطلاعات از Google Sheets"
        description={
          pendingAction?.type === 'pull'
            ? `اطلاعات ثبت‌شده در فایل «${pendingAction.meta.title}» خوانده می‌شود و جایگزین داده‌های فعلی این دستگاه خواهد شد. در صورت نیاز، ابتدا یک فایل پشتیبان JSON ذخیره کنید.`
            : ''
        }
        confirmLabel="تایید و بارگذاری روی دستگاه"
        variant="danger"
        onCancel={() => setPendingAction(null)}
        onConfirm={executeConfirmedAction}
      />
    </section>
  );
};
