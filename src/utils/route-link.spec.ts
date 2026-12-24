import { parseRouteLink } from './route-link';

describe('parseRouteLink', () => {
  const strava = 'https://strava-embeds.com/route/';
  const rideWithGps = 'https://ridewithgps.com/embeds?type=route&id=';
  const komoot = (id: string) => `https://www.komoot.com/tour/${id}/embed?profile=1`;

  for (const [link, embedUrl] of [
    ['https://www.strava.com/routes/1', strava + '1'],
    ['https://strava.com/routes/27516/', strava + '27516'],
    ['https://www.strava.com/routes/3034785466066837022', strava + '3034785466066837022'], // too large for a number
    ['HTTPS://WWW.Strava.com/routes/1?utm_source=x&id=2#map', strava + '1'],
    [' https://www.strava.com/routes/1 ', strava + '1'],
    ['https://ridewithgps.com/routes/100', rideWithGps + '100'],
    ['https://www.ridewithgps.com/routes/100?lang=es', rideWithGps + '100'],
    ['https://www.komoot.com/tour/123', komoot('123')],
    ['https://komoot.com/tour/123/', komoot('123')],
    ['https://www.komoot.com/de-de/tour/123?ref=wtd', komoot('123')],
  ]) {
    it(`has a map for ${link}`, () => expect(parseRouteLink(link)!.embed!.url).toBe(embedUrl));
  }

  for (const link of [
    // Other pages of the same sites
    'https://www.strava.com/activities/1',
    'https://www.strava.com/routes/',
    'https://www.strava.com/routes/abc',
    'https://www.strava.com/routes/1abc',
    'https://www.strava.com/routes/1/edit',
    'https://www.strava.com/routes/123456789012345678901',
    'https://www.strava.com/routes/١',
    'https://www.strava.com/x/routes/1',
    'https://www.strava.com/?u=/routes/1',
    'https://www.strava.com/#/routes/1',
    'https://strava.app.link/abc',
    'https://strava-embeds.com/route/1',
    'https://ridewithgps.com/trips/100',
    'https://ridewithgps.com/routes/100?privacy_code=abc',
    'https://ridewithgps.com/embeds?type=route&id=100',
    'https://www.komoot.com/smarttour/123',
    'https://www.komoot.com/tour/123/embed',
    'https://www.komoot.com/de-de-de/tour/123',
    // Not quite these sites
    'http://www.strava.com/routes/1',
    'https://www.strava.com.evil.example/routes/1',
    'https://evil-strava.com/routes/1',
    'https://evil.example/www.strava.com/routes/1',
    'https://evil.example/?https://www.strava.com/routes/1',
    'https://evil.example#https://www.strava.com/routes/1',
    'https://wwwxstrava.com/routes/1',
    'https://m.strava.com/routes/1',
    'https://www.strava.com./routes/1',
    'https://www.str\u0430va.com/routes/1', // Cyrillic a
    // Unusual addresses
    'https://user:password@www.strava.com/routes/1',
    'https://www.strava.com@evil.example/routes/1',
    'https://www.strava.com:443/routes/1',
    'https://www.strava.com:8443/routes/1',
    'https:\\\\www.strava.com/routes/1',
    'https://www.strava.com\\@evil.example/routes/1',
    'https://www.strava.com/a/../routes/1',
    'https://www.strava.com/routes/1/../../login',
    'https://www.strava.com/routes/1%2F..%2F2',
    'https://www.strava.com/ro\nutes/1',
    'https://www.strava.com//routes/1',
  ]) {
    it(`only links to ${JSON.stringify(link)}`, () => {
      const parsed = parseRouteLink(link);
      expect(parsed).not.toBeNull();
      expect(parsed!.embed).toBeNull();
    });
  }

  for (const link of [undefined, '', '  ', 'strava.com/routes/1', '/ride/1', 'javascript:alert(1)', 'data:text/html,hi', 'blob:https://www.strava.com/routes/1', 'https://']) {
    it(`does not link to ${JSON.stringify(link)}`, () => expect(parseRouteLink(link)).toBeNull());
  }

  it('says where the link really goes', () => {
    expect(parseRouteLink('https://www.strava.com/routes/1')!.host).toBe('strava.com');
    expect(parseRouteLink('https://www.strava.com@evil.example/routes/1')!.host).toBe('evil.example');
    expect(parseRouteLink('https://www.str\u0430va.com/routes/1')!.host).toBe('xn--strva-6ve.com');
  });
});
