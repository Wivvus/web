import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';

@Injectable({ providedIn: 'root' })
export class SportRedirectService {
  private response = inject(SSR_RESPONSE, { optional: true });

  constructor(private router: Router) {}

  /**
   * If loading an event failed because it is of another sport, goes to the same
   * page for that sport and returns true. Otherwise returns false.
   */
  redirect(err: any): boolean {
    const sport = err?.error?.sport;
    if (sport !== 'run' && sport !== 'ride') return false;
    const url = this.router.url.replace(/^\/(run|ride)\//, `/${sport}/`);
    if (this.response) {
      // An event's sport never changes, so crawlers can remember this.
      this.response.redirect(301, url);
    } else {
      this.router.navigateByUrl(url, { replaceUrl: true });
    }
    return true;
  }
}
