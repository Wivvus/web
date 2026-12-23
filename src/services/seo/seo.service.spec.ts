import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment.development';
import { Event } from '../../models/event.model';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  const content = (selector: string) => document.querySelector(selector)?.getAttribute('content');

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
});
