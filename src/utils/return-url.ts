import { siteOrigins } from './sites';

/**
 * The page to return to after logging in: a path on this site, or the address of a page on
 * another of our sites. Anyone can write a link with a returnUrl, so anything else becomes
 * the home page. Use SiteService.open to go there.
 */
export function safeReturnUrl(value: string | null | undefined): string {
  // Browsers read a backslash as a slash, and leave out tabs and line breaks.
  if (!value || /[\\\s\u0000-\u001f\u007f]/.test(value)) return '/';
  // Compared as text, as nothing that starts with an origin and a slash can lead elsewhere.
  const origin = siteOrigins().find(origin => value.startsWith(`${origin}/`)) ?? '';
  const path = value.slice(origin.length);
  return /^\/(?!\/)/.test(path) && !isLoginPage(path) ? value : '/';
}

/** Returning to these would only ask for another login, or go round in circles. */
function isLoginPage(path: string): boolean {
  try {
    return /^\/(login|register|set-password|auth)(?![^/;?#])/.test(decodeURIComponent(path));
  } catch {
    return true;
  }
}
