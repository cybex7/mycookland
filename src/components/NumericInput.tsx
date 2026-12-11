import React, { useEffect, useState } from 'react';
import {
  formatPersianInteger,
  formatPersianNumber,
  parseNumericInput,
  toPersianDigits,
} from '../utils/format';

interface NumericInputProps {
  value: number;
  onChange: (value: number) => void;
  allowDecimal?: boolean;
  maxDecimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  id?: string;
  suffix?: string;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  allowDecimal = true,
  maxDecimals = 3,
  min = 0,
  max,
  placeholder,
  className = '',
  ariaLabel,
  id,
  suffix,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const formatForDisplay = (num: number): string => {
    if (!Number.isFinite(num)) return '';
    return allowDecimal
      ? formatPersianNumber(num, maxDecimals)
      : formatPersianInteger(num);
  };

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatForDisplay(value));
    }
  }, [value, isFocused, allowDecimal, maxDecimals]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    const editable =
      value === 0
        ? ''
        : allowDecimal
          ? toPersianDigits(String(value).replace('.', '٫'))
          : toPersianDigits(String(Math.round(value)));
    setDraft(editable);
    requestAnimationFrame(() => {
      e.target.select();
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    const parsed = parseNumericInput(raw);
    let clamped = parsed;
    if (typeof min === 'number' && clamped < min) clamped = min;
    if (typeof max === 'number' && clamped > max) clamped = max;
    onChange(allowDecimal ? clamped : Math.round(clamped));
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseNumericInput(draft);
    let clamped = parsed;
    if (typeof min === 'number' && clamped < min) clamped = min;
    if (typeof max === 'number' && clamped > max) clamped = max;
    const finalValue = allowDecimal ? clamped : Math.round(clamped);
    onChange(finalValue);
    setDraft(formatForDisplay(finalValue));
  };

  if (suffix) {
    return (
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          dir="ltr"
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={isFocused ? draft : formatForDisplay(value)}
          onFocus={handleFocus}
          onChange={handleChange}
          onBlur={handleBlur}
          className={`tabular-nums text-right ${className}`}
        />
        <span className="pointer-events-none absolute left-3 text-xs text-slate-500 select-none">
          {suffix}
        </span>
      </div>
    );
  }

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      dir="ltr"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={isFocused ? draft : formatForDisplay(value)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={`tabular-nums text-right ${className}`}
    />
  );
};
