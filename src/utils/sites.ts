import { environment } from '../environments/environment.development';
import { Sport } from '../models/event.model';

/**
 * Wivvus has a main site for all sports, and a site for each of these sports that can be switched
 * on in src/environments. See docs/sport-sites.md. The other sports are only on the main site.
 */
const SITE_SPORTS = ['run', 'ride'] as const satisfies readonly Sport[];

/** A sport that has its own site, whether or not it is on. */
export type SiteSport = typeof SITE_SPORTS[number];

function siteOf(sport: Sport): { url: string, enabled: boolean } | null {
  const siteSport = SITE_SPORTS.find(other => other === sport);
  return siteSport ? environment.sportSites[siteSport] : null;
}

/** The origins that belong to Wivvus, whether or not their site is on. */
export function siteOrigins(): string[] {
  return [environment.appUrl, ...SITE_SPORTS.map(sport => environment.sportSites[sport].url)];
}

/** The sport whose site has exactly this hostname, whether or not it is on. Anything else counts as the main site. */
export function sportOfHost(hostname: string | undefined): SiteSport | null {
  return SITE_SPORTS.find(sport => new URL(environment.sportSites[sport].url).hostname === hostname?.toLowerCase()) ?? null;
}

/** The site to show a sport's events on when the current one doesn't have them. */
export function siteUrlFor(sport: Sport): string {
  const site = siteOf(sport);
  return site?.enabled ? site.url : environment.appUrl;
}

/** Where to go on the main site instead of a path on a sport site that is off. */
export function mainUrlFor(sport: SiteSport, path: string): string {
  const match = /^\/(\d*)\/?(\?.*)?$/.exec(path);
  if (!match) return environment.appUrl + (path.startsWith('/') ? path : '/');
  const [, id, query = ''] = match;
  return id
    ? `${environment.appUrl}/${sport}/${id}${query}`
    : `${environment.appUrl}/?sport=${sport}${query.replace('?', '&')}`;
}

/** Runs always had short links, which their site redirects to the main one while it is off. */
export function shareUrl(sport: Sport, id: number): string {
  const site = siteOf(sport);
  return site && (site.enabled || sport === 'run') ? `${site.url}/${id}` : `${environment.appUrl}/${sport}/${id}`;
}
