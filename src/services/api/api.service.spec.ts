import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment.development';
import { Event } from '../../models/event.model';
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

  it('uses the run endpoints unless told otherwise', () => {
    api.createEvent(new Event()).subscribe();
    api.updateEvent(7, new Event()).subscribe();
    api.attend(7).subscribe();
    expect(http.match({ method: 'POST', url: `${environment.apiUrl}/run/7/attend` }).length).toBe(1);
    expect(http.match({ method: 'POST', url: `${environment.apiUrl}/run` }).length).toBe(1);
    expect(http.match({ method: 'PUT', url: `${environment.apiUrl}/run/7` }).length).toBe(1);
  });

  it('sends rides to the ride endpoints with their details and local start time', () => {
    const ride = { avg_speed_kmh: 25, all_speeds: false, ride_type: 'road' as const, elevation_gain_m: 300, route_url: '' };
    const event: Event = { ...new Event(), start_time: '2099-07-01T07:30:00Z', start_time_local: '2099-07-01T09:30', ride };
    api.createEvent(event, ['Long route'], 'ride').subscribe();
    api.updateEvent(7, event, [], 'ride').subscribe();

    const { body } = http.expectOne({ method: 'POST', url: `${environment.apiUrl}/ride` }).request;
    expect(body.ride).toEqual(ride);
    expect(body.options).toEqual(['Long route']);
    expect(body.start_time_local).toBe('2099-07-01T09:30');
    expect(body.start_time).toBeUndefined();
    http.expectOne({ method: 'PUT', url: `${environment.apiUrl}/ride/7` });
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
});
