/**
 * @file Floating amber status pill shown only when the device loses network connectivity.
 *
 * Reassures workshop staff that offline calculations and `localStorage` persistence
 * continue working uninterrupted, and hides automatically when back online (`no-print`).
 */

import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm md:bottom-4"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
      <span>حالت آفلاین فعال است — تمام اطلاعات شما به‌صورت محلی ذخیره و محاسبه می‌شود.</span>
    </div>
  );
};
