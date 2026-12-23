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
});
