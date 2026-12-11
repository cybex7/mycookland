/**
 * @file Multi-page Persian onboarding walkthrough modal (`WelcomeGuideModal`).
 *
 * Shown automatically on a user's first visit (tracked via `GUIDE_SEEN_KEY` in
 * `App.tsx`) and reopenable anytime from the Settings tab. Opens with a personal
 * greeting («خوش اومدی نوشین عزیزم به برنامه نوشین‌پز») and walks through all 5
 * core capabilities with Next/Previous controls and clickable step indicators.
 */

import React, { useState } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  Heart,
  Package,
  Settings,
  X,
} from 'lucide-react';
import { formatPersianNumber } from '../utils/format';

interface WelcomeGuideModalProps {
  open: boolean;
  onClose: () => void;
}

/** Content model for a single slide in the onboarding carousel. */
interface GuideSlide {
  id: string;
  icon: React.FC<{ className?: string }>;
  title: string;
  subtitle: string;
  points: string[];
  highlight?: string;
}

/** Ordered walkthrough pages covering welcome, calculator, recipes, materials, settings, and Google Sheets/PWA. */
const GUIDE_SLIDES: GuideSlide[] = [
  {
    id: 'welcome',
    icon: Heart,
    title: 'خوش اومدی نوشین عزیزم به برنامه نوشین‌پز',
    subtitle:
      'این برنامه اختصاصاً برای مدیریت کارگاه فرآورده‌های پروتئینی، محاسبه دقیق بهای تمام‌شده، مقیاس‌دهی تولید و قیمت‌گذاری محصولات تو ساخته شده است.',
    points: [
      'تمام محاسبات و اعداد به‌صورت کاملاً فارسی و دقیق (با واحد تومان و کیلوگرم/گرم) انجام می‌شود.',
      'روی گوشی در محیط کارگاه و روی کامپیوتر به‌راحتی و حتی بدون اینترنت کار می‌کند.',
      'در چند صفحه کوتاه بعدی، تمام امکانات برنامه را قدم‌به‌قدم با هم مرور می‌کنیم.',
    ],
    highlight: 'برای شروع آشنایی با بخش‌های برنامه، دکمه «بعدی» را بزن.',
  },
  {
    id: 'calculator',
    icon: Calculator,
    title: '۱. ماشین‌حساب تولید و برگه کارگاه',
    subtitle:
      'صفحه اصلی برنامه برای کار روزمره کارگاه است: فقط محصول و وزن تولید هدف (مثلاً ۱٫۲ کیلوگرم یا ۲۰ کیلوگرم) را وارد کن.',
    points: [
      'مقدار تمام مواد اولیه، ادویه‌ها، کاور، بسته‌بندی و دستمزد به‌صورت خودکار به نسبت وزن تولید مقیاس‌دهی می‌شود.',
      'مقادیر کمتر از ۱ کیلوگرم به‌صورت خودکار به گرم (مثلاً ۳۵۰ گرم) نشان داده می‌شوند تا پای ترازو هیچ اشتباهی رخ ندهد.',
      'می‌توانی بین «برگه کارگاه (بدون قیمت)» برای پرسنل و «برگه مالی (با قیمت)» جابه‌جا شوی و لیست را کپی، چاپ یا به اکسل تبدیل کنی.',
    ],
  },
  {
    id: 'recipes',
    icon: ClipboardList,
    title: '۲. دستور پخت‌ها و فرمولاسیون',
    subtitle:
      'در این بخش می‌توانی فرمولاسیون هر محصول (مثل کالباس مرغ، سوسیس آلمانی و...) را به‌صورت جدولی بسازی، ویرایش کنی یا از روی آن کپی بگیری.',
    points: [
      'برای هر دستور پخت یک «خروجی پایه به کیلوگرم» تعریف می‌کنی تا تمام محاسبات بر اساس آن مقیاس‌دهی شوند.',
      'جدول‌ها به دو بخش تفکیک شده‌اند: «مواد اولیه» و «هزینه‌های جانبی تولید» (کاور متری، وکیوم، دستمزد سرآشپز و کارگر).',
      'در پایین صفحه ویرایش، بهای تمام‌شده هر کیلو و قیمت نهایی فروش به‌صورت زنده هنگام تایپ محاسبه می‌شود.',
    ],
  },
  {
    id: 'materials',
    icon: Package,
    title: '۳. بانک مواد اولیه و به‌روزرسانی آنی قیمت‌ها',
    subtitle:
      'قیمت خرید تمام مواد اولیه، ادویه‌ها، کاورها و نرخ ساعتی دستمزدها در یک جدول مرکزی نگهداری می‌شود.',
    points: [
      'اگر مثلاً کیسه ۵ کیلویی ادویه یا رول ۵۰ متری کاور می‌خری، کافی است مقدار بسته و قیمت خریدش را بزنی تا قیمت واحد به‌صورت خودکار حساب شود.',
      'با تغییر قیمت هر ماده اولیه در این جدول، قیمت تمام دستور پخت‌ها و محاسبات تولید همان لحظه به‌طور خودکار به‌روز می‌شوند.',
      'وقتی آماده ثبت اطلاعات واقعی کارگاهت شدی، با دکمه «پاک کردن داده‌های نمونه» می‌توانی داده‌های آزمایشی را حذف کنی.',
    ],
  },
  {
    id: 'settings',
    icon: Settings,
    title: '۴. تنظیمات سربار، سود و پشتیبان‌گیری',
    subtitle:
      'در بخش تنظیمات می‌توانی درصد سربار کارگاه (برق، گاز، آب و استهلاک دستگاه‌ها) و درصد سود پیش‌فرض محصولات را تنظیم کنی.',
    points: [
      'حالت پیش‌فرض روی «سود روی بهای تمام‌شده (Markup)» تنظیم شده که برای فروش مستقیم به مصرف‌کننده کاملاً ساده و شفاف است (و هر زمان بخواهی می‌توانی به حاشیه سود Margin تغییرش دهی).',
      'هر زمان بخواهی می‌توانی با یک کلیک فایل پشتیبان JSON دانلود کنی یا از کل لیست قیمت‌ها و مواد اولیه خروجی اکسل فارسی (CSV) بگیری.',
    ],
  },
  {
    id: 'sheets',
    icon: Cloud,
    title: '۵. دیتابیس شخصی روی Google Sheets و نصب روی گوشی',
    subtitle:
      'اطلاعات تو هم به‌صورت آفلاین روی دستگاه ذخیره می‌شود و هم می‌توانی آن را به گوگل شیت شخصی خودت وصل کنی.',
    points: [
      'در تب «تنظیمات» با حساب گوگل خودت وارد شو تا یک فایل Google Sheets اختصاصی در گوگل درایو تو ساخته شود و اطلاعاتت بین گوشی و کامپیوتر همگام بماند.',
      'تمام مواد اولیه و دستور پخت‌ها در ۴ تب فارسی خوانا داخل گوگل شیت ذخیره می‌شوند و پیش از هر ذخیره یا بارگذاری از تو تایید گرفته می‌شود.',
      'همچنین می‌توانی برنامه «نوشین‌پز» را مثل یک اپلیکیشن واقعی روی صفحه اصلی گوشی نصب کنی تا در کارگاه بدون اینترنت هم همیشه در دسترس باشد.',
    ],
    highlight: 'همه‌چیز آماده است! هر زمان نیاز به مرور دوباره داشتی، از بخش «تنظیمات» می‌توانی دوباره این راهنما را باز کنی.',
  },
];

export const WelcomeGuideModal: React.FC<WelcomeGuideModalProps> = ({
  open,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  React.useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  if (!open) return null;

  const slide = GUIDE_SLIDES[stepIndex];
  const Icon = slide.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === GUIDE_SLIDES.length - 1;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-guide-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 tabular-nums">
            <span>راهنمای نوشین‌پز</span>
            <span aria-hidden="true">·</span>
            <span>
              صفحه {formatPersianNumber(stepIndex + 1, 0)} از{' '}
              {formatPersianNumber(GUIDE_SLIDES.length, 0)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن راهنما"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-6 gap-1 bg-slate-100 px-5 py-1.5">
          {GUIDE_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`صفحه ${idx + 1}`}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= stepIndex ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            />
          ))}
        </div>

        {/* Scrollable Slide Body */}
        <div className="overflow-y-auto px-5 py-6 sm:px-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Icon className="h-6 w-6" />
          </div>

          <h2
            id="welcome-guide-title"
            className="mt-4 text-lg font-bold leading-snug text-slate-900 sm:text-xl"
          >
            {slide.title}
          </h2>

          <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
            {slide.subtitle}
          </p>

          <ul className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-700">
            {slide.points.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          {slide.highlight && (
            <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium leading-relaxed text-emerald-900">
              {slide.highlight}
            </div>
          )}
        </div>

        {/* Bottom Navigation Bar with Next / Previous */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <ChevronRight className="h-4 w-4" />
                <span>قبلی</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 whitespace-nowrap"
              >
                رد کردن راهنما
              </button>
            )}
          </div>

          {!isLast ? (
            <button
              type="button"
              onClick={() =>
                setStepIndex((prev) =>
                  Math.min(GUIDE_SLIDES.length - 1, prev + 1)
                )
              }
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <span>بعدی</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <span>شروع کار با نوشین‌پز</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
