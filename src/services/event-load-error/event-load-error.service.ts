import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { SportRedirectService } from '../sport-redirect/sport-redirect.service';

@Injectable({ providedIn: 'root' })
export class EventLoadErrorService {
  private platformId = inject(PLATFORM_ID);
  private response = inject(SSR_RESPONSE, { optional: true });

  constructor(private router: Router, private sportRedirect: SportRedirectService) {}

  /**
   * Deals with an event page that failed to load. Returns true if the page
   * should show NotFoundComponent, which sets the 404 status.
   */
  handle(err: any): boolean {
    if (this.sportRedirect.redirect(err)) return false;
    if (isPlatformBrowser(this.platformId)) {
      this.router.navigate(['/']);
    } else if (err.status === 404) {
      return true;
    } else {
      // Tells crawlers to come back later rather than drop the page.
      this.response?.status(503);
    }
    return false;
  }
}
