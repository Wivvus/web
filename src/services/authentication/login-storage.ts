import { environment } from '../../environments/environment.development';
import { sportOfHost } from '../../utils/sites';

/**
 * Keeps the login in a cookie that wivvus.com shares with its sport sites. Only for the browser:
 * the web server gets the cookie too but must not use it, and the API must never accept it, as
 * that would let other websites make requests as the user.
 */
export interface Login {
  token: string;
  provider: string;
  /** In seconds, like the token's own expiry. */
  expires: number;
  user: UserInfo;
  /** Null if the browser doesn't store it, so that it is only known to this page. */
  savedIn: 'cookie' | 'localStorage' | null;
}

export interface UserInfo {
  email: string;
  name: string;
  picture: string;
  sub: string;
  db_id: number;
}

/** What is stored. The rest comes from the token. */
type StoredLogin = Pick<Login, 'token' | 'provider'> & Pick<UserInfo, 'picture'>;

const COOKIE = 'wivvus_login';
/** Browsers drop cookies over 4096 bytes. Tokens take up to about 1500, so only a very long picture address goes over this. */
const MAX_LENGTH = 3000;
/** Where the login was before there were sport sites. */
const OLD_KEYS = ['id_token', 'user_info', 'auth_provider'];

/** Reads the login when the page opens, moving it from localStorage if it is still there and the browser stores cookies. */
export function loadLogin(): Login | null {
  const login = readLogin() ?? readOldLogin();
  if (!login) {
    removeOldLogin();
    return null;
  }
  // Also if it was in the cookie, as Safari drops cookies 7 days after a script last wrote them.
  return saveLogin({ token: login.token, provider: login.provider, picture: login.user.picture });
}

/** The login in the cookie, or null if there is none, it has expired or it can't be read. */
export function readLogin(): Login | null {
  const prefix = `${cookieName(location)}=`;
  const cookie = document.cookie.split('; ').find(cookie => cookie.startsWith(prefix));
  try {
    return cookie ? parseLogin(JSON.parse(decodeURIComponent(cookie.slice(prefix.length))), 'cookie') : null;
  } catch {
    return null;
  }
}

/** This page's login after any changes in other tabs and on our other sites, or null if it has ended. */
export function currentLogin(login: Login | null): Login | null {
  const saved = readLogin();
  if (saved || !login || login.savedIn === 'cookie') return saved;
  if (login.savedIn === 'localStorage') return readOldLogin();
  return login.expires > now() ? login : null;
}

/** Returns the login also if the browser doesn't store it, or null if the token can't be used. */
export function saveLogin(stored: StoredLogin): Login | null {
  const login = parseLogin(stored, null);
  if (!login) return null;
  let value = encodeURIComponent(JSON.stringify(stored));
  // The header shows an initial instead.
  if (value.length > MAX_LENGTH) value = encodeURIComponent(JSON.stringify({ ...stored, picture: '' }));
  document.cookie = loginCookie(value, login.expires - now(), location);
  const saved = readLogin();
  if (saved?.token === login.token) {
    removeOldLogin();
    return saved;
  }
  // The browser blocks cookies. Another account must not come back when the page is reloaded.
  document.cookie = loginCookie('', 0, location);
  const old = readOldLogin();
  if (old?.token === login.token) return { ...login, savedIn: 'localStorage' };
  if (old?.user.sub !== login.user.sub) removeOldLogin();
  return login;
}

export function removeLogin(): void {
  document.cookie = loginCookie('', 0, location);
  removeOldLogin();
}

/** The cookie to set on a page. Other hosts, such as localhost, don't share it. */
export function loginCookie(value: string, maxAge: number, page: Pick<Location, 'protocol' | 'hostname'>): string {
  const main = new URL(environment.appUrl).hostname;
  // Browsers don't accept a domain without a dot.
  const shared = main.includes('.') && (page.hostname === main || sportOfHost(page.hostname) !== null);
  return `${cookieName(page)}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax`
    + (shared ? `; Domain=${main}` : '')
    + (page.protocol === 'https:' ? '; Secure' : '');
}

/** With this prefix, browsers don't let a page without HTTPS plant a login of its own. */
function cookieName(page: Pick<Location, 'protocol'>): string {
  return page.protocol === 'https:' ? `__Secure-${COOKIE}` : COOKIE;
}

function readOldLogin(): Login | null {
  try {
    return parseLogin({
      token: localStorage.getItem('id_token'),
      provider: localStorage.getItem('auth_provider'),
      picture: oldPicture(),
    }, 'localStorage');
  } catch {
    return null;
  }
}

function oldPicture(): string {
  try {
    return JSON.parse(localStorage.getItem('user_info') ?? '{}')?.picture;
  } catch {
    return '';
  }
}

function removeOldLogin(): void {
  try {
    OLD_KEYS.forEach(key => localStorage.removeItem(key));
  } catch {
    // Browsers that block all storage throw an error, and have no old login.
  }
}

/** Only checks what the pages rely on. The API checks the token itself. */
function parseLogin(stored: any, savedIn: Login['savedIn']): Login | null {
  const token = stored?.token;
  if (typeof token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const { sub, email, name, exp } = decodePayload(token) ?? {};
  const id = Number(sub);
  if (!Number.isSafeInteger(id) || id <= 0 || typeof exp !== 'number' || exp <= now()) return null;
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  return {
    token,
    provider: text(stored.provider) || 'google',
    expires: exp,
    user: { sub: String(id), db_id: id, email: text(email), name: text(name), picture: text(stored.picture) },
    savedIn,
  };
}

function decodePayload(token: string): any {
  try {
    const binary = atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))));
  } catch {
    return null;
  }
}

export function now(): number {
  return Math.floor(Date.now() / 1000);
}
