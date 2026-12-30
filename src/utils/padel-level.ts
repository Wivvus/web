import { hasMoreDecimals, parseDecimal } from './decimal';

/** What is wrong with a padel level that someone typed, or null, also if it is empty. Mirrors the API's check, which has the final say. */
export function levelError(name: string, text: string): string | null {
  if (hasMoreDecimals(text, 1)) return `${name} can only have one decimal, such as 3.5.`;
  const level = parseLevel(text);
  return level === null || (level >= 1 && level <= 7) ? null : `${name} must be a number from 1.0 to 7.0.`;
}

export function parseLevel(text: string): number | null {
  return parseDecimal(text, 1);
}
