import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment.development';
import { AdminEventsPage } from '../../models/admin-event.model';
import { Event, plainOption } from '../../models/event.model';
import { ApiService } from './api.service';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const longRoute = { ...plainOption(), text: 'Long route', max_attendees: 8 };

  it('uses the run endpoints unless told otherwise', () => {
    api.createEvent(new Event(), 'run', 'key').subscribe();
    api.updateEvent(7, new Event()).subscribe();
    api.attend(7).subscribe();
    expect(http.expectOne({ method: 'POST', url: `${environment.apiUrl}/run/7/attend` }).request.body).toEqual({});
    expect(http.expectOne({ method: 'POST', url: `${environment.apiUrl}/run` }).request.body.creation_key).toBe('key');
    expect('creation_key' in http.expectOne({ method: 'PUT', url: `${environment.apiUrl}/run/7` }).request.body).toBeFalse();
  });

  it('asks for padel events for someone with a level, or for any level by not naming one', () => {
    api.getEvents(undefined, { level: 3.5, dateFrom: '2099-01-01' }, 'padel').subscribe();
    http.expectOne(`${environment.apiUrl}/events?sport=padel&level=3.5&date_from=2099-01-01`);
    api.getEvents(undefined, {}, 'padel').subscribe();
    http.expectOne(`${environment.apiUrl}/events?sport=padel`);
  });

  it('sends rides to the ride endpoints with their details and local start time', () => {
    const ride = { avg_speed_kmh: 25, all_speeds: false, ride_type: 'road' as const, elevation_gain_m: 300, route_url: '' };
    const event: Event = { ...new Event(), start_time: '2099-07-01T07:30:00Z', start_time_local: '2099-07-01T09:30', ride, sign_up_options: [longRoute] };
    api.createEvent(event, 'ride', 'key').subscribe();
    api.updateEvent(7, event, 'ride').subscribe();

    const { body } = http.expectOne({ method: 'POST', url: `${environment.apiUrl}/ride` }).request;
    expect(body.ride).toEqual(ride);
    expect(body.sign_up_options).toEqual([{ id: null, text: 'Long route', max_attendees: 8, price_per_player: null }]);
    expect(body.start_time_local).toBe('2099-07-01T09:30');
    expect(body.start_time).toBeUndefined();
    expect(body.creation_key).toBe('key');
    http.expectOne({ method: 'PUT', url: `${environment.apiUrl}/ride/7` });
  });

  it('sends the start time as it was if there is no local one, also for admins', () => {
    const event: Event = { ...new Event(), start_time: '2099-07-01T07:30:20Z', start_time_local: '' };
    api.updateEvent(7, event).subscribe();
    api.updateEventAsAdmin(7, event, 'run').subscribe();
    for (const path of ['/run/7', '/admin/run/7']) {
      const { body } = http.expectOne({ method: 'PUT', url: environment.apiUrl + path }).request;
      expect([body.start_time, body.start_time_local]).toEqual(['2099-07-01T07:30:20Z', '']);
    }
  });

  // The API reads a request with any of the old fields as one from an older website, and then ignores sign_up_options.
  for (const [name, options] of [
    ['one option without a text', [{ id: null, text: '', max_attendees: 4, price_per_player: 5, attendee_count: 2 }]],
    ['several options', [{ id: 12, text: 'Join event', max_attendees: 4, price_per_player: 5, attendee_count: 2 }, { id: null, text: 'Just to watch', max_attendees: null, price_per_player: null, attendee_count: 0 }]],
  ] as const) {
    it(`sends ${name} without the old fields that the API sent`, () => {
      const loaded = {
        ...new Event(), start_time: '2099-07-01T07:30:20Z', sign_up_options: [...options],
        options: options.filter(({ id }) => id).map(({ id, text }) => ({ id, text })), max_attendees: 4,
        padel: { all_levels: true, duration_minutes: 90, court_booked: true, price_per_player: 5, currency: 'EUR' },
      } as any as Event;
      api.createEvent(loaded, 'padel', 'key').subscribe();
      api.updateEvent(7, loaded, 'padel').subscribe();
      api.updateEventAsAdmin(7, loaded, 'padel').subscribe();
      const requests = http.match(() => true);
      expect(requests.length).toBe(3);
      for (const { request: { body } } of requests) {
        for (const old of ['options', 'max_attendees']) expect(old in body).withContext(old).toBeFalse();
        expect(body.padel).toEqual({ all_levels: true, duration_minutes: 90, court_booked: true, currency: 'EUR' });
        expect(body.sign_up_options).toEqual(options.map(({ id, text, max_attendees, price_per_player }) => ({ id, text, max_attendees, price_per_player })));
      }
    });
  }

  it('sends GPX files as form data', () => {
    const file = new File(['<gpx/>'], 'loop.gpx');
    api.parseGpx(file).subscribe();
    api.uploadGpx(7, file).subscribe();
    api.deleteGpx(7).subscribe();
    for (const [method, path] of [['POST', '/gpx/parse'], ['PUT', '/ride/7/gpx']]) {
      const { body } = http.expectOne({ method, url: environment.apiUrl + path }).request;
      expect((body.get('gpx') as File).name).toBe('loop.gpx');
    }
    http.expectOne({ method: 'DELETE', url: `${environment.apiUrl}/ride/7/gpx` });
  });

  it('sends the search for users in the body, as it can be an email address', () => {
    api.getAdminUsers('ana@example.com', 2).subscribe();
    const { request } = http.expectOne(`${environment.apiUrl}/admin/users/search?page=2`);
    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ q: 'ana@example.com' });
  });

  it('has requests about a user for admins', () => {
    const url = `${environment.apiUrl}/admin`;
    api.getAdminUser(7).subscribe();
    http.expectOne({ method: 'GET', url: `${url}/user/7` });
    api.renameUserAsAdmin(7, 'Ana').subscribe();
    expect(http.expectOne({ method: 'PUT', url: `${url}/user/7` }).request.body).toEqual({ name: 'Ana' });
    api.deleteUserAsAdmin(7).subscribe();
    http.expectOne({ method: 'DELETE', url: `${url}/user/7` });
    api.getAdminUserEvents(7, 'attendee', 2).subscribe();
    http.expectOne({ method: 'GET', url: `${url}/events?attendee=7&page=2` });
  });

  it('has separate requests for admins', () => {
    const event: Event = { ...new Event(), start_time: '2099-07-01T07:30:00Z', start_time_local: '2099-07-01T09:30' };
    const url = `${environment.apiUrl}/admin`;
    api.getAdminEvents({ search: '', sport: 'all', from: '', to: '', page: 1 }).subscribe();
    http.expectOne(`${url}/events?sport=all&page=1`);
    api.getAdminEvents({ search: 'a&b;c+d 100%é', sport: 'ride', from: '2026-01-02', to: '2026-01-03', page: 4 }).subscribe();
    http.expectOne(`${url}/events?sport=ride&page=4&q=a%26b%3Bc%2Bd%20100%25%C3%A9&date_from=2026-01-02&date_to=2026-01-03`);
    for (const sport of ['run', 'ride'] as const) {
      api.updateEventAsAdmin(7, event, sport).subscribe();
      const { body } = http.expectOne({ method: 'PUT', url: `${url}/${sport}/7` }).request;
      expect([body.start_time_local, body.start_time, body.sign_up_options.length]).toEqual(['2099-07-01T09:30', undefined, 1]);
      api.deleteEventAsAdmin(7, sport).subscribe();
      http.expectOne({ method: 'DELETE', url: `${url}/${sport}/7` });
    }
    api.uploadGpxAsAdmin(7, new File(['<gpx/>'], 'loop.gpx')).subscribe();
    expect(http.expectOne({ method: 'PUT', url: `${url}/ride/7/gpx` }).request.body.get('gpx').name).toBe('loop.gpx');
    api.deleteGpxAsAdmin(7).subscribe();
    http.expectOne({ method: 'DELETE', url: `${url}/ride/7/gpx` });
  });

  it('lists all sports unless told otherwise', () => {
    api.getEvents().subscribe();
    http.expectOne(`${environment.apiUrl}/events?sport=all`);
  });

  it('lists a sport with its filters', () => {
    api.getEvents({ latMin: 1, latMax: 2, lngMin: 3, lngMax: 4 }, { minSpeed: 20, maxSpeed: 30, rideType: 'road', minLength: 5 }, 'ride').subscribe();
    http.expectOne(`${environment.apiUrl}/events?sport=ride&lat_min=1&lat_max=2&lng_min=3&lng_max=4&min_speed=20&max_speed=30&ride_type=road&min_length=5`);
    api.getEvents(undefined, { minPace: 4, maxPace: 6 }, 'run').subscribe();
    http.expectOne(`${environment.apiUrl}/events?sport=run&min_pace=4&max_pace=6`);
  });

  for (const sport of ['run', 'ride'] as const) {
    it(`uses the ${sport} endpoints for everything on the detail page`, () => {
      const url = `${environment.apiUrl}/${sport}/7`;
      api.getEvent(7, sport).subscribe();
      api.deleteEvent(7, sport).subscribe();
      api.getRatings(7, sport).subscribe();
      api.getAttendees(7, sport).subscribe();
      api.dropAttendance(7, sport).subscribe();
      api.attend(7, 3, sport).subscribe();
      api.rateEvent(7, 5, 'Great', sport).subscribe();
      http.expectOne({ method: 'GET', url });
      http.expectOne({ method: 'DELETE', url });
      http.expectOne({ method: 'GET', url: `${url}/ratings` });
      http.expectOne({ method: 'GET', url: `${url}/attendees` });
      http.expectOne({ method: 'DELETE', url: `${url}/attend` });
      expect(http.expectOne({ method: 'POST', url: `${url}/attend` }).request.body).toEqual({ option_id: 3 });
      expect(http.expectOne({ method: 'POST', url: `${url}/rate` }).request.body).toEqual({ score: 5, comment: 'Great' });
    });
  }

  describe('with events of a sport that the website does not know', () => {
    const events = [{ id: 1, sport: 'run' }, { id: 2, sport: 'chess' }, { id: 3, sport: 'ride' }, { id: 4 }];
    const known = [events[0], events[2], events[3]] as any[];

    it('leaves them out of the list, the map and the account page', () => {
      const bbox = { latMin: 1, latMax: 2, lngMin: 3, lngMax: 4 };
      for (const request of [api.getEvents(), api.getEvents(bbox), api.getUserEvents()]) {
        let result: Event[] | undefined;
        request.subscribe(answer => result = answer);
        http.expectOne(({ method }) => method === 'GET').flush(events);
        expect(result).toEqual(known);
      }
    });

    it('leaves them out of the lists for admins, but not out of the total', () => {
      for (const request of [
        api.getAdminEvents({ search: '', sport: 'all', from: '', to: '', page: 2 }),
        api.getAdminUserEvents(7, 'organiser', 2),
        api.getAdminUserEvents(7, 'attendee', 2),
      ]) {
        let result: AdminEventsPage | undefined;
        request.subscribe(answer => result = answer);
        http.expectOne(({ method }) => method === 'GET').flush({ events, total: 29, page: 2, per_page: 25 });
        expect(result).toEqual({ events: known, total: 29, page: 2, per_page: 25 });
      }
    });
  });
});
