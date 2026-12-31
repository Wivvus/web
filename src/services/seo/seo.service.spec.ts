import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SeoService } from './seo.service';
import { Event, EventAddress, PadelDetails } from '../../models/event.model';
import { environment } from '../../environments/environment.development';

const padel: PadelDetails = {
  all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 90, court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', currency: 'EUR',
};

describe('SeoService', () => {
  const content = (selector: string) => document.querySelector(selector)?.getAttribute('content');

  for (const [sport, title, events] of [[null, 'Wivvus', 'runs, rides and padel events'], ['run', 'Runs | Wivvus', 'runs'], ['ride', 'Rides | Wivvus', 'rides'], ['padel', 'Padel | Wivvus', 'padel events']] as const) {
    it(`describes the home page for ${events}, always as the page of the main site`, () => {
      TestBed.inject(SeoService).setDefault(sport);
      expect(document.title).toBe(title);
      expect(content('meta[property="og:title"]')).toBe(title);
      expect(content('meta[name="description"]')).toBe(`Find and join local ${events} near you.`);
      expect(content('meta[property="og:url"]')).toBe(environment.appUrl);
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(environment.appUrl);
    });
  }

  it('describes a run', () => {
    TestBed.inject(SeoService).setEvent({ ...new Event(), id: 7, sport: 'run', name: 'Park run', distance_km: 10, pace_min_km: 6 });
    expect(content('meta[property="og:url"]')).toBe(`${environment.appUrl}/run/7`);
    expect(content('meta[name="description"]')).toBe('10 km · 6 min/km');
  });

  it('describes a ride, which has no pace', () => {
    const { pace_min_km, all_paces, ...ride } = { ...new Event(), id: 7, sport: 'ride' as const, name: 'Sunday loop', distance_km: 40, description: 'Hills' };
    TestBed.inject(SeoService).setEvent(ride as Event);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${environment.appUrl}/ride/7`);
    expect(content('meta[property="og:url"]')).toBe(`${environment.appUrl}/ride/7`);
    expect(content('meta[name="description"]')).toBe('40 km · Hills');
  });

  it('gives the speed and type of a ride', () => {
    const ride = { avg_speed_kmh: 25, all_speeds: false, ride_type: 'gravel' as const, elevation_gain_m: 0, route_url: '' };
    const event: Event = { ...new Event(), id: 7, sport: 'ride', name: 'Sunday loop', start_time: '2099-07-05T09:30:00Z', timezone: 'UTC', distance_km: 40, ride };
    const seo = TestBed.inject(SeoService);
    seo.setEvent(event);
    expect(document.title).toBe('Sunday loop | Wivvus');
    for (const tag of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      expect(content(tag)).toMatch(/^Sunday,? 5 July 2099 · 40 km · 25 km\/h · Gravel ride$/);
    }
    seo.setEvent({ ...event, ride: { ...ride, all_speeds: true } });
    expect(content('meta[name="description"]')).toContain('all speeds welcome');
  });

  it('leaves the picture for link previews, which is in index.html, as it is', () => {
    const doc = document.implementation.createHTMLDocument();
    const picture = '<meta property="og:image" content="picture.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
      + '<meta property="og:image:alt" content="Logo"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="picture.png">'
      + '<meta name="twitter:image:alt" content="Logo">';
    doc.head.innerHTML = picture;
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc }] });
    const seo = TestBed.inject(SeoService);
    const tags = () => Array.from(doc.querySelectorAll('meta[property^="og:image"], meta[name="twitter:card"], meta[name^="twitter:image"]'), tag => tag.outerHTML).join('');

    seo.setEvent(Object.assign(new Event(7, 'Park run'), { location: { lat: 41.4036, long: 2.1744 } }));
    expect(tags()).withContext('event').toBe(picture);
    seo.setDefault();
    expect(tags()).withContext('home page').toBe(picture);
    seo.setPage('Cookies', 'What we store', '/cookies');
    expect(tags()).withContext('other page').toBe(picture);
  });

  describe('for a padel event', () => {
    const event: Event = { ...new Event(), id: 7, sport: 'padel', name: 'Friday padel', start_time: '2099-07-05T09:30:00Z', timezone: 'UTC', description: 'Bring water', padel };

    it('gives the level and length, but nothing about the court or paying', () => {
      TestBed.inject(SeoService).setEvent(event);
      expect(document.title).toBe('Friday padel | Wivvus');
      expect(content('meta[property="og:url"]')).toBe(`${environment.appUrl}/padel/7`);
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${environment.appUrl}/padel/7`);
      for (const tag of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
        expect(content(tag)).toMatch(/^Sunday,? 5 July 2099 · level 3\.4 to 3\.9 · 90 min · Bring water$/);
      }
    });

    for (const [text, level] of [
      ['level 3.0 to 4.5', { level_min: 3, level_max: 4.5 }], ['level 3.5', { level_min: 3.5, level_max: 3.5 }],
      ['all levels welcome', { all_levels: true, level_min: null, level_max: null }],
    ] as [string, Partial<PadelDetails>][]) {
      it(`says "${text}"`, () => {
        TestBed.inject(SeoService).setEvent({ ...event, start_time: '', padel: { ...padel, ...level } });
        expect(content('meta[name="description"]')).toBe(`${text} · 90 min · Bring water`);
      });
    }

    it('leaves out missing details', () => {
      const seo = TestBed.inject(SeoService);
      seo.setEvent({ ...event, start_time: '', padel: undefined });
      expect(content('meta[name="description"]')).toBe('Bring water');
      seo.setEvent({ ...event, start_time: '', description: '' });
      expect(content('meta[name="description"]')).toBe('level 3.4 to 3.9 · 90 min');
    });
  });
});

describe('SeoService structured data', () => {
  const address: EventAddress = {
    street: 'Carrer de Mallorca', postcode: '08013', city: 'Barcelona', region: 'Catalunya', country_code: 'ES',
  };
  let seo: SeoService;
  let doc: Document;

  beforeEach(() => {
    // A separate document, so that the test page's own head isn't changed.
    doc = document.implementation.createHTMLDocument();
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc }] });
    seo = TestBed.inject(SeoService);
  });

  const run = (changes: Partial<Event> = {}): Event => Object.assign(new Event(7, 'Morning run'), {
    description: 'An easy loop',
    start_time: '2027-01-09T09:30:00+01:00',
    location: { lat: 41.4036, long: 2.1744 },
    address,
  }, changes);
  const scripts = () => Array.from(doc.querySelectorAll('script'));
  const data = () => JSON.parse(scripts()[0].textContent!);

  it('describes a run with an address', () => {
    seo.setEvent(run());
    expect(scripts().length).toBe(1);
    expect(scripts()[0].type).toBe('application/ld+json');
    expect(data()).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: 'Morning run',
      startDate: '2027-01-09T09:30:00+01:00',
      description: 'An easy loop',
      url: `${environment.appUrl}/run/7`,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Carrer de Mallorca',
          postalCode: '08013',
          addressLocality: 'Barcelona',
          addressRegion: 'Catalunya',
          addressCountry: 'ES',
        },
        geo: { '@type': 'GeoCoordinates', latitude: 41.4036, longitude: 2.1744 },
      },
    });
  });

  it('describes a ride in its own words', () => {
    seo.setEvent(run({ sport: 'ride', name: 'Sunday loop', description: 'Two climbs' }));
    expect(data().url).toBe(`${environment.appUrl}/ride/7`);
    expect(scripts()[0].textContent).not.toMatch(/\brun\b/i);
  });

  for (const [when, start_time, timezone, minutes, end] of [
    ['on the same day', '2027-01-09T09:30:00+01:00', 'Europe/Madrid', 90, '2027-01-09T11:00:00+01:00'],
    ['after midnight', '2027-12-31T23:00:00-05:00', 'America/New_York', 90, '2028-01-01T00:30:00-05:00'],
    ['at midnight', '2027-01-09T22:30:00+05:30', 'Asia/Kolkata', 90, '2027-01-10T00:00:00+05:30'],
    ['in UTC', '2027-01-09T09:30:00Z', 'Europe/London', 60, '2027-01-09T10:30:00Z'],
    ['after the clock goes forward', '2027-03-28T01:30:00+01:00', 'Europe/Madrid', 90, '2027-03-28T04:00:00+02:00'],
    ['after the clock goes back', '2027-10-31T02:30:00+02:00', 'Europe/Madrid', 90, '2027-10-31T03:00:00+01:00'],
  ] as const) {
    it(`says when a padel event ends: ${when}`, () => {
      seo.setEvent(run({ sport: 'padel', start_time, timezone, padel: { ...padel, duration_minutes: minutes } }));
      expect(data().startDate).toBe(start_time);
      expect(data().endDate).toBe(end);
      expect(Date.parse(end) - Date.parse(start_time)).toBe(minutes * 60 * 1000);
      expect(data().url).toBe(`${environment.appUrl}/padel/7`);
      expect(scripts()[0].textContent).not.toMatch(/euros|offer|price/i);
    });
  }

  it("doesn't say when an event ends if that isn't known", () => {
    for (const changes of [
      { sport: 'run' }, { sport: 'ride' }, { sport: 'padel' }, { sport: 'padel', padel, timezone: '' }, { sport: 'padel', padel, timezone: 'Mars/Olympus' },
    ] as Partial<Event>[]) {
      seo.setEvent(run({ timezone: 'Europe/Madrid', ...changes }));
      expect('endDate' in data()).withContext(JSON.stringify(changes)).toBeFalse();
    }
  });

  it('leaves out unknown details', () => {
    seo.setEvent(run({ description: '', address: { street: '', postcode: '', city: 'Rupit', region: '', country_code: '' } }));
    expect('description' in data()).toBeFalse();
    expect(data().location.address).toEqual({ '@type': 'PostalAddress', addressLocality: 'Rupit' });
  });

  it('keeps names and descriptions inside the element', () => {
    const hostile = '</script><script>alert(1)</script><!--<script>';
    seo.setEvent(run({ name: hostile, description: hostile }));
    expect(scripts()[0].textContent).not.toContain('<');
    expect(data().name).toBe(hostile);
    expect(data().description).toBe(hostile);
  });

  it('replaces the previous run', () => {
    seo.setEvent(run());
    seo.setEvent(run({ name: 'Evening run' }));
    expect(scripts().length).toBe(1);
    expect(data().name).toBe('Evening run');
  });

  for (const [reason, value] of [
    ['no address', null],
    ['no address field', undefined],
    ['no city', { ...address, city: '' }],
  ] as const) {
    it(`adds nothing for a run with ${reason}, and removes the previous run`, () => {
      seo.setEvent(run());
      seo.setEvent(run({ address: value as EventAddress | null }));
      expect(scripts().length).toBe(0);
    });
  }
});
