import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SeoService } from './seo.service';
import { Event, EventAddress } from '../../models/event.model';
import { environment } from '../../environments/environment.development';

describe('SeoService', () => {
  const content = (selector: string) => document.querySelector(selector)?.getAttribute('content');

  for (const [sport, title, events] of [[null, 'Wivvus', 'runs and rides'], ['run', 'Runs | Wivvus', 'runs'], ['ride', 'Rides | Wivvus', 'rides']] as const) {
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
