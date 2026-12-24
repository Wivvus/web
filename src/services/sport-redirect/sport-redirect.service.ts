import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { siteUrlFor } from '../../utils/sites';
import { SiteService } from '../site/site.service';

@Injectable({ providedIn: 'root' })
export class SportRedirectService {
  private response = inject(SSR_RESPONSE, { optional: true });

  constructor(private router: Router, private site: SiteService) {}

  /**
   * If loading an event failed because it is of another sport, goes to the same
   * page for that sport and returns true. Otherwise returns false.
   */
  redirect(err: any): boolean {
    const sport = err?.error?.sport;
    if (sport !== 'run' && sport !== 'ride') return false;
    // Short links on a sport site don't say the sport.
    const url = this.router.url.replace(/^\/((run|ride)\/)?/, `/${sport}/`);
    if (this.site.sport) {
      this.site.leave(siteUrlFor(sport) + url, { replace: true });
    } else if (this.response) {
      // An event's sport never changes, so crawlers can remember this.
      this.response.redirect(301, url);
    } else {
      this.router.navigateByUrl(url, { replaceUrl: true });
    }
    return true;
  }
}
