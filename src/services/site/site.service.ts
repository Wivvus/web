import { Injectable, inject } from '@angular/core';
import { DOCUMENT, PlatformLocation } from '@angular/common';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment.development';
import { Sport } from '../../models/event.model';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { siteUrlFor, sportOfHost } from '../../utils/sites';

/** Knows which of our sites this is, and goes to the others. */
@Injectable({ providedIn: 'root' })
export class SiteService {
  private document = inject(DOCUMENT);
  private router = inject(Router);
  private response = inject(SSR_RESPONSE, { optional: true });

  /** The only sport on this site, or null on the main site. */
  readonly sport = this.currentSport(inject(PlatformLocation).hostname);
  readonly url = this.sport ? siteUrlFor(this.sport) : environment.appUrl;

  private currentSport(hostname: string): Sport | null {
    const sport = sportOfHost(hostname);
    return sport && environment.sportSites[sport].enabled ? sport : null;
  }

  /** Goes to an address outside this site. Temporary on the server, as sport sites can be switched on and off. */
  leave(url: string, { replace = false } = {}): void {
    if (this.response) {
      this.response.redirect(302, url);
    } else if (replace) {
      this.document.location.replace(url);
    } else {
      this.document.location.assign(url);
    }
  }

  /** Goes to an address from safeReturnUrl, on this site or another of ours, instead of the current page. */
  open(returnUrl: string): void {
    const path = returnUrl.startsWith(`${this.url}/`) ? returnUrl.slice(this.url.length) : returnUrl;
    if (path.startsWith('/')) {
      this.router.navigateByUrl(path, { replaceUrl: true });
    } else {
      this.leave(path, { replace: true });
    }
  }

  reload(): void {
    this.document.location.reload();
  }
}
