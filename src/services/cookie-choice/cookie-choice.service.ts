import { Injectable, NgZone, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged } from 'rxjs/operators';

/** Null means that no choice was made, so optional cookies stay off. */
export type CookieChoice = 'accepted' | 'rejected' | null;

const STORAGE_KEY = 'cookie_choice';

/** Increase it when the optional items or what they collect change, so that everyone is asked again. */
const VERSION = 1;

/** The only place that reads and writes the choice about optional cookies. */
@Injectable({ providedIn: 'root' })
export class CookieChoiceService {
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private zone = inject(NgZone);
  private subject = new BehaviorSubject<CookieChoice>(this.read());

  /** The current choice, and then each different one, also when made in another tab. */
  readonly choice$: Observable<CookieChoice> = this.subject.pipe(distinctUntilChanged());

  constructor() {
    if (!this.isBrowser) return;
    const readAgain = () => this.zone.run(() => this.subject.next(this.read()));
    window.addEventListener('storage', event => {
      // The key is null when everything was cleared.
      if (event.key === STORAGE_KEY || event.key === null) readAgain();
    });
    // A page restored with Back missed those events. Capturing runs this before
    // other listeners, so that nothing is collected without consent.
    window.addEventListener('pageshow', event => {
      if (event.persisted) readAgain();
    }, { capture: true });
  }

  choose(choice: 'accepted' | 'rejected'): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, choice }));
    } catch {
      // Without storage, the choice lasts until the page is closed or reloaded.
    }
    this.subject.next(choice);
  }

  private read(): CookieChoice {
    if (!this.isBrowser) return null;
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
      const known = stored.version === VERSION && (stored.choice === 'accepted' || stored.choice === 'rejected');
      return known ? stored.choice : null;
    } catch {
      return null; // nothing stored, damaged, or storage is blocked
    }
  }
}
