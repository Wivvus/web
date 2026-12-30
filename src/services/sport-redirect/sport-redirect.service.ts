import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { SPORTS } from '../../models/event.model';
import { siteUrlFor } from '../../utils/sites';
import { isKnownSport } from '../../utils/sport-filter';
import { SiteService } from '../site/site.service';

/** The start of an event page's path. Short links on a sport site don't say the sport. */
const PATH_START = new RegExp(`^/((${SPORTS.join('|')})/)?`);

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
    if (!isKnownSport(sport)) return false;
    const url = this.router.url.replace(PATH_START, `/${sport}/`);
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
