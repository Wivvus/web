import { environment } from '../environments/environment.development';
import { sportOfHost } from './sites';

/**
 * Cookies that wivvus.com shares with its sport sites. Only for the browser: the web server gets
 * them too, but doesn't use them.
 */

/** The value of a cookie, or null if there is none or it's damaged. */
export function readSharedCookie(name: string): string | null {
  const prefix = `${cookieName(name, location)}=`;
  const cookie = document.cookie.split('; ').find(cookie => cookie.startsWith(prefix));
  try {
    return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
  } catch {
    return null;
  }
}

/** Browsers can refuse this without an error, so read the cookie again to be sure. */
export function writeSharedCookie(name: string, value: string, maxAge: number): void {
  document.cookie = sharedCookie(name, value, maxAge, location);
}

export function removeSharedCookie(name: string): void {
  writeSharedCookie(name, '', 0);
}

/** The cookie to set on a page. Other hosts, such as localhost, don't share it. */
export function sharedCookie(name: string, value: string, maxAge: number, page: Pick<Location, 'protocol' | 'hostname'>): string {
  const main = new URL(environment.appUrl).hostname;
  // Browsers don't accept a domain without a dot.
  const shared = main.includes('.') && (page.hostname === main || sportOfHost(page.hostname) !== null);
  return `${cookieName(name, page)}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`
    + (shared ? `; Domain=${main}` : '')
    + (page.protocol === 'https:' ? '; Secure' : '');
}

/** With this prefix, browsers don't let a page without HTTPS plant a cookie of its own. */
function cookieName(name: string, page: Pick<Location, 'protocol'>): string {
  return page.protocol === 'https:' ? `__Secure-${name}` : name;
}
