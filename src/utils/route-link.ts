/** A link to a route, which comes from a ride's creator. */
export interface RouteLink {
  url: string;
  /** Where the link really goes. */
  host: string;
  /** Only for sites that we show maps from. */
  embed: { site: string, url: string } | null;
}

/**
 * The only sites that we show maps from. The patterns are strict on purpose, as they match
 * the address as it was written: anything unusual about it makes it a plain link. IDs can be
 * too large for a number.
 */
const EMBEDS: { site: string, page: RegExp, embedUrl: (id: string) => string }[] = [
  {
    site: 'Strava',
    page: /^https:\/\/(?:www\.)?strava\.com\/routes\/(\d{1,20})\/?(?:[?#]|$)/i,
    embedUrl: id => `https://strava-embeds.com/route/${id}`,
  },
  {
    site: 'RideWithGPS',
    page: /^https:\/\/(?:www\.)?ridewithgps\.com\/routes\/(\d{1,20})\/?(?:[?#]|$)/i,
    embedUrl: id => `https://ridewithgps.com/embeds?type=route&id=${id}`,
  },
  {
    site: 'Komoot',
    page: /^https:\/\/(?:www\.)?komoot\.com\/(?:[a-z]{2}-[a-z]{2}\/)?tour\/(\d{1,20})\/?(?:[?#]|$)/i,
    embedUrl: id => `https://www.komoot.com/tour/${id}/embed?profile=1`,
  },
];

/** Returns null unless the link is a web address. */
export function parseRouteLink(link = ''): RouteLink | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  return { url: url.href, host: url.hostname.replace(/^www\./, ''), embed: findEmbed(link.trim(), url) };
}

function findEmbed(link: string, url: URL): RouteLink['embed'] {
  // RideWithGPS adds this code to links to private routes, which its embed may not show.
  if (url.searchParams.has('privacy_code')) return null;
  for (const { site, page, embedUrl } of EMBEDS) {
    const id = page.exec(link)?.[1];
    if (id) return { site, url: embedUrl(id) };
  }
  return null;
}
