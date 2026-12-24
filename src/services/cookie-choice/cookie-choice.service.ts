import { Injectable, NgZone, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';
import { readSharedCookie, removeSharedCookie, writeSharedCookie } from '../../utils/shared-cookie';

/** Null means that no choice was made, so optional cookies stay off. */
export type CookieChoice = 'accepted' | 'rejected' | null;

interface StoredChoice {
  choice: 'accepted' | 'rejected';
  /** When it was made, in seconds. */
  date: number;
}

/** The name of the cookie, and of the item in localStorage if the browser blocks cookies. */
const NAME = 'cookie_choice';

/** Increase it when the optional items or what they collect change, so that everyone is asked again. */
const VERSION = 1;

const DAY = 24 * 60 * 60;
/** After this we ask again. */
const LIFETIME = 365 * DAY;
/** When we first asked. Choices from before they were in the cookie have no date, and count from here. */
const FIRST_ASKED = Date.UTC(2026, 11, 24) / 1000;

/** The only place that reads and writes the choice about optional cookies, which our sites share. */
@Injectable({ providedIn: 'root' })
export class CookieChoiceService {
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private zone = inject(NgZone);
  /** Only set if the browser doesn't store it. The choice then lasts until the page is closed or reloaded. */
  private unsaved: StoredChoice | null = null;
  private subject = new BehaviorSubject<CookieChoice>(this.load());

  /** The current choice, and then each different one, also when made in another tab or on another of our sites. */
  readonly choice$: Observable<CookieChoice> = this.subject.pipe(distinctUntilChanged());

  constructor() {
    if (!this.isBrowser) return;
    const readAgain = () => { this.readAgain(); };
    // Tells open pages at once, also in the background. Not all browsers have it.
    (window as any).cookieStore?.addEventListener('change', readAgain);
    // For those, and for pages restored with Back. Other listeners can still run first, so
    // MetricsService reads the choice again itself before PostHog collects or sends anything.
    for (const event of ['focus', 'visibilitychange', 'pageshow', 'pagehide']) window.addEventListener(event, readAgain, { capture: true });
    // For browsers that block cookies.
    window.addEventListener('storage', event => {
      // The key is null when everything was cleared.
      if (event.key === NAME || event.key === null) this.readAgain();
    });
  }

  choose(choice: 'accepted' | 'rejected'): void {
    this.save({ choice, date: now() });
    this.subject.next(choice);
  }

  /** The choice as it is now. If it has changed elsewhere, this tells the rest of the page first. */
  readAgain(): CookieChoice {
    if (!this.isBrowser) return null;
    const choice = this.stored()?.choice ?? null;
    if (choice !== this.subject.value) this.zone.run(() => this.subject.next(choice));
    return choice;
  }

  /** Reads the choice when the page opens, moving it from localStorage if it's still there. */
  private load(): CookieChoice {
    if (!this.isBrowser) return null;
    const stored = this.stored();
    // Also if it was in the cookie, as Safari drops cookies 7 days after a script last wrote them.
    if (stored) this.save(stored);
    return stored?.choice ?? null;
  }

  private save(stored: StoredChoice): void {
    const value = JSON.stringify({ version: VERSION, ...stored });
    this.unsaved = null;
    writeSharedCookie(NAME, value, stored.date + LIFETIME - now());
    const saved = readSharedCookie(NAME) === value;
    if (!saved) removeSharedCookie(NAME);
    try {
      // An older choice must not come back.
      localStorage.removeItem(NAME);
      if (!saved) localStorage.setItem(NAME, value);
    } catch {
      if (!saved) this.unsaved = stored;
    }
  }

  private stored(): StoredChoice | null {
    const cookie = readSharedCookie(NAME);
    if (cookie !== null) return parse(cookie);
    if (this.unsaved) return this.unsaved;
    try {
      return parse(localStorage.getItem(NAME));
    } catch {
      return null; // storage is blocked
    }
  }
}

function parse(value: string | null): StoredChoice | null {
  try {
    const { version, choice, date = FIRST_ASKED } = JSON.parse(value!);
    const known = version === VERSION && (choice === 'accepted' || choice === 'rejected');
    // The clock can have been put back a little since.
    const current = typeof date === 'number' && date > now() - LIFETIME && date < now() + DAY;
    return known && current ? { choice, date: Math.min(date, now()) } : null;
  } catch {
    return null; // nothing stored, or damaged
  }
}

function now(): number {
  return Math.floor(Date.now() / 1000);
}
