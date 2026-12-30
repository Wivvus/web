import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { environment } from '../../environments/environment.development';
import { Sport } from '../../models/event.model';
import { SiteService } from '../../services/site/site.service';
import { safeReturnUrl } from '../../utils/return-url';
import { SiteSport, siteUrlFor } from '../../utils/sites';

/** For pages that only the main site has, such as the login page. They return to this site afterwards. */
export const mainSiteGuard: CanActivateFn = (_route, state) => {
  const site = inject(SiteService);
  if (!site.sport) return true;

  const router = inject(Router);
  const url = router.parseUrl(state.url);
  const returnUrl = safeReturnUrl(url.queryParamMap.get('returnUrl') ?? router.url);
  url.queryParams = { ...url.queryParams, returnUrl: returnUrl.startsWith('/') ? site.url + returnUrl : returnUrl };
  leave(site, router, environment.appUrl + router.serializeUrl(url));
  return false;
};

/** For the pages of a sport, which another sport's site doesn't have. */
export const sportGuard: CanActivateFn = (route, state) => {
  const site = inject(SiteService);
  const sport: Sport = route.data['sport'];
  if (!site.sport || site.sport === sport) return true;
  leave(site, inject(Router), siteUrlFor(sport) + state.url);
  return false;
};

/** Matches short links such as run.wivvus.com/7 on the sport's site. Hash IDs (Wivvus/web#19) will need to match too. */
export const shortLink = (sport: SiteSport): CanMatchFn => (_route, segments) =>
  inject(SiteService).sport === sport && /^\d+$/.test(segments[0].path);

function leave(site: SiteService, router: Router, url: string): void {
  site.leave(url, { replace: router.getCurrentNavigation()?.extras.replaceUrl });
}
