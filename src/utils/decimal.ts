// Decimals that people type in text fields, with a comma or a point. Number fields don't suit
// them, as it depends on the browser whether those take a comma, ignore it or call it wrong.

/** Null for an empty text, and NaN for anything but digits with at most that many decimals, such as "1,000", which could be 1 or 1000. */
export function parseDecimal(text: string, decimals: number): number | null {
  const typed = text.trim();
  if (!typed) return null;
  return isDecimal(typed) && !hasMoreDecimals(typed, decimals) ? Number(typed.replace(',', '.')) : NaN;
}

/** Whether the text would be a number if it had fewer decimals. */
export function hasMoreDecimals(text: string, decimals: number): boolean {
  return isDecimal(text.trim()) && (text.trim().split(/[.,]/)[1]?.length ?? 0) > decimals;
}

/** For filling in a field: with the reader's comma or point, but always in digits that parseDecimal reads. */
export function decimalText(value: number | null | undefined, decimals: number, locale?: string): string {
  return value?.toLocaleString(locale, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false, numberingSystem: 'latn',
  } as Intl.NumberFormatOptions) ?? '';
}

function isDecimal(text: string): boolean {
  return /^\d+([.,]\d*)?$/.test(text);
}
