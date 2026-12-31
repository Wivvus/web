import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import * as leaflet from 'leaflet';
import { EventsMapComponent } from './eventsMap.component';
import { SPORT_ICONS } from '../sportIcon/sportIcon.component';
import { ApiService } from '../../../services/api/api.service';
import { Event, EventFilters, SPORTS, Sport, SportFilter, plainOption } from '../../../models/event.model';

describe('EventsMapComponent', () => {
  const L = (leaflet as any).default ?? leaflet;
  let component: any;
  let results: Event[];
  let container: HTMLElement;
  let getEvents: jasmine.Spy;

  const limited = (attendee_count: number, max_attendees: number): Partial<Event> =>
    ({ attendee_count, sign_up_options: [{ ...plainOption(), attendee_count, max_attendees }] });
  const run = (id: number, attendee_count = 0): Event =>
    Object.assign(new Event(), { id, name: `Run ${id}`, attendee_count, location: { lat: 51.5, long: -0.1 } });

  const ride = (id: number): Event => ({
    ...run(id), sport: 'ride', name: `Ride ${id}`, distance_km: 40,
    ride: { avg_speed_kmh: 25, all_speeds: false, ride_type: 'road', elevation_gain_m: 0, route_url: '' },
  });

  const refreshWith = (...events: Event[]) => {
    results = events;
    component.ngOnChanges();
  };

  beforeEach(() => {
    getEvents = jasmine.createSpy('getEvents').and.callFake(() => of(results));
    TestBed.configureTestingModule({
      imports: [EventsMapComponent],
      providers: [{ provide: ApiService, useValue: { getEvents } }],
    });
    // The view is never initialised, so the test loads no tiles and needs no geolocation.
    component = TestBed.createComponent(EventsMapComponent).componentInstance;
    container = document.createElement('div');
    container.style.cssText = 'width:400px;height:400px';
    document.body.appendChild(container);
    component.L = L;
    component.map = L.map(container, { center: [51.5, -0.1], zoom: 12, fadeAnimation: false });
    refreshWith(run(1, 3), run(2));
    component.markers.get(1).openPopup();
  });

  afterEach(() => {
    component.map.remove();
    component.map = undefined;
    container.remove();
  });

  const popupText = () => container.querySelector('.leaflet-popup')?.textContent;

  it('keeps the popup open and up to date when the event is still in the results', () => {
    refreshWith(run(2), run(1, 4));
    expect(popupText()).toContain('4 attending');
  });

  it('shows the limit, or that the event is full', () => {
    refreshWith({ ...run(1), ...limited(3, 8) });
    expect(popupText()).toContain('3 of 8 attending');
    refreshWith({ ...run(1), ...limited(8, 8) });
    expect(popupText()).toContain('Full');
    expect(popupText()).not.toContain('attending');
    refreshWith({ ...run(1, 8), sign_up_options: [...limited(8, 8).sign_up_options!, { ...plainOption(), id: 2, text: 'Just to watch' }] });
    expect(popupText()).toContain('8 attending');
    expect(popupText()).not.toContain('Full');
    refreshWith(run(1, '<em>9</em>' as any));
    expect(container.querySelector('.leaflet-popup em')).toBeNull();
  });

  it('does not reopen a popup the user closed', () => {
    component.map.closePopup();
    refreshWith(run(1, 3), run(2));
    expect(popupText()).toBeUndefined();
  });

  it('removes the marker and its popup when the event leaves the results', () => {
    refreshWith(run(2));
    expect(popupText()).toBeUndefined();
    expect(container.querySelectorAll('.leaflet-marker-icon').length).toBe(1);
  });

  it('shows event text containing markup as plain text', () => {
    const name = '<em class="x">Hill</em> reps';
    refreshWith({ ...run(1), name });
    expect(container.querySelector('.leaflet-popup strong')?.textContent).toBe(name);
    expect(container.querySelector('.leaflet-popup em')).toBeNull();
    expect(container.querySelector('.leaflet-popup a[href="/run/1"]')?.textContent).toBe('View event →');
  });

  it('tells rides from runs, with stats and a link that suit them', () => {
    refreshWith(run(1), ride(3));
    const labels = Array.from(container.querySelectorAll('.leaflet-marker-icon')).map(m => m.getAttribute('aria-label'));
    expect(labels).toEqual(['Run: Run 1', 'Ride: Ride 3']);
    const pictures = ['run', 'ride'].map(sport => container.querySelector(`.event-marker-${sport} path:last-child`)!.getAttribute('d'));
    expect(pictures[0]).not.toBe(pictures[1]);
    component.markers.get(3).openPopup();
    expect(Array.from(container.querySelectorAll('.leaflet-popup span[style*="border-radius"]')).map(s => s.textContent)).toEqual(['40 km', '25 km/h', 'Road']);
    expect(container.querySelector('.leaflet-popup a[href="/ride/3"]')).not.toBeNull();
  });

  it('shows padel events with their own picture, link and stats', () => {
    const padel = { all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 90, court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', currency: 'EUR' };
    refreshWith(run(1), { ...run(5), sport: 'padel', name: 'Padel 5', ...limited(4, 4), padel });
    expect(Array.from(container.querySelectorAll('.leaflet-marker-icon')).map(m => m.getAttribute('aria-label'))).toEqual(['Run: Run 1', 'Padel: Padel 5']);
    component.markers.get(5).openPopup();
    expect(container.querySelector('.leaflet-popup a[href="/padel/5"]')).not.toBeNull();
    expect(Array.from(container.querySelectorAll('.leaflet-popup span[style*="border-radius"]')).map(s => s.textContent)).toEqual([jasmine.stringMatching(/^Level 3[.,]4–3[.,]9$/), '90 min']);
    expect(popupText()).toContain('Full');
    refreshWith({ ...run(5), sport: 'padel', name: 'Padel 5', ...limited(1, 4) });
    expect(popupText()).toContain('1 of 4 attending');
    expect(container.querySelectorAll('.leaflet-popup span[style*="border-radius"]').length).toBe(0);
  });

  it('draws the picture of its sport in each pin', () => {
    refreshWith(run(1), ride(3), { ...run(5), sport: 'padel' });
    const pictures = SPORTS.map(sport => container.querySelector(`.event-marker-${sport} path:last-child`)!.getAttribute('d'));
    expect(pictures).toEqual(SPORTS.map(sport => SPORT_ICONS[sport].path));
    expect(new Set(pictures).size).toBe(SPORTS.length);
  });

  it('gives the pins of two sports a different shade or outline, not only another picture or colour', () => {
    refreshWith(run(1), ride(3), { ...run(5), sport: 'padel' });
    const looks = ['run', 'ride', 'padel'].map(sport => {
      const outline = container.querySelector<SVGPathElement>(`.event-marker-${sport} path:first-child`)!;
      return { shape: outline.getAttribute('d'), fill: outline.style.fill };
    });
    expect(looks.map(({ fill }) => fill)).toEqual(['var(--black)', 'var(--yellow)', 'var(--white)']);
    expect(looks[0].shape).toBe(looks[1].shape);
    expect(looks[2].shape).not.toBe(looks[0].shape);
  });

  it('shows runs and rides as usual if the API also has a sport that the website does not know', () => {
    const answer = [{ ...run(4), sport: 'chess' as Sport }, run(1), ride(3)];
    const api = new ApiService({ get: () => of(answer) } as unknown as HttpClient);
    getEvents.and.callFake((...args: Parameters<ApiService['getEvents']>) => api.getEvents(...args));
    component.ngOnChanges();
    expect(Array.from(component.markers.keys())).toEqual([1, 3]);
    expect(Array.from(container.querySelectorAll('.leaflet-marker-icon')).map(m => m.getAttribute('aria-label'))).toEqual(['Run: Run 1', 'Ride: Ride 3']);
    expect(component.loadFailed).toBeFalse();
  });

  it('removes markers of other sports at once when the sport changes, keeping open popups', () => {
    refreshWith(run(1), ride(3));
    component.markers.get(3).openPopup();
    const pending = new Subject<Event[]>();
    getEvents.and.returnValue(pending);
    component.sport = 'ride' as SportFilter;
    component.ngOnChanges();
    expect(getEvents.calls.mostRecent().args[2]).toBe('ride');
    expect(Array.from(component.markers.keys())).toEqual([3]);
    expect(popupText()).toContain('Ride 3');
  });

  it('ignores a slow answer to an earlier request', () => {
    const slow = new Subject<Event[]>();
    getEvents.and.returnValue(slow);
    component.ngOnChanges();
    getEvents.and.callFake(() => of(results));
    refreshWith(run(2));
    slow.next([run(1)]);
    expect(Array.from(component.markers.keys())).toEqual([2]);
  });

  it('shows ampersands and quotes in event names as typed', () => {
    const name = `Tom & Jo's "Easy" 5k &amp; coffee`;
    refreshWith({ ...run(1), name });
    expect(container.querySelector('.leaflet-popup strong')?.textContent).toBe(name);
  });

  it('knows when events could not be loaded, until they are', () => {
    getEvents.and.returnValue(throwError(() => ({ status: 500 })));
    component.fetchAndRender();
    expect(component.loadFailed).toBeTrue();
    getEvents.and.callFake(() => of(results));
    component.fetchAndRender();
    expect(component.loadFailed).toBeFalse();
  });

  describe('when loading fails', () => {
    const ids = () => Array.from(component.markers.keys());
    const change = (inputs: { filters?: EventFilters, sport?: SportFilter }) => {
      Object.assign(component, inputs);
      component.ngOnChanges();
    };

    beforeEach(() => {
      refreshWith(run(1), ride(3));
      getEvents.and.returnValue(throwError(() => ({ status: 500 })));
    });

    it('removes markers that may not match new filters', () => {
      change({ filters: { minLength: 5 } });
      expect(ids()).toEqual([]);
      expect(container.querySelectorAll('.leaflet-marker-icon').length).toBe(0);
      getEvents.and.callFake(() => of(results));
      component.fetchAndRender();
      expect(ids()).toEqual([1, 3]);
    });

    it('keeps the markers and open popup after moving the map', () => {
      component.markers.get(3).openPopup();
      component.fetchAndRender();
      expect(ids()).toEqual([1, 3]);
      expect(popupText()).toContain('Ride 3');
    });

    it('keeps markers of the selected sport only if the filters stay the same', () => {
      change({ sport: 'ride' });
      expect(ids()).toEqual([3]);
      change({ sport: 'all', filters: { minLength: 5 } });
      expect(ids()).toEqual([]);
    });
  });
});
