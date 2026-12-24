import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, RideDetails } from '../../../models/event.model';
import { RideDetailComponent } from './rideDetail.component';

describe('RideDetailComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let fixture: ComponentFixture<RideDetailComponent>;

  const details: RideDetails = { avg_speed_kmh: 25, all_speeds: false, ride_type: 'mtb', elevation_gain_m: 850, route_url: 'https://www.strava.com/routes/1' };

  function open(ride?: RideDetails, distance = 62.5): void {
    api.getEvent.and.returnValue(of({
      ...new Event(), id: 7, sport: 'ride' as const, name: 'Sunday loop', creator_name: 'Ana',
      start_time: '2099-07-01T09:30:00+02:00', timezone: 'Europe/Madrid', distance_km: distance, ride,
    }));
    fixture = TestBed.createComponent(RideDetailComponent);
    fixture.detectChanges();
  }

  function stats(): Record<string, string> {
    const found: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('event-stat'));
    return Object.fromEntries(found.map(stat => [
      stat.querySelector('.stat-label')!.textContent!, stat.querySelector('.stat-value')!.textContent!.trim(),
    ]));
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getEvent', 'getRatings']);
    api.getRatings.and.returnValue(of({ ratings: [], average: null }));
    router = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl'], { url: '/ride/7' });
    TestBed.configureTestingModule({
      imports: [RideDetailComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { getUser: () => null, isAuthenticated: () => false } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({}) } } },
      ],
    });
  });

  it('shows the stats, with the start in the timezone of the ride', () => {
    open(details);
    expect(api.getEvent).toHaveBeenCalledOnceWith(7, 'ride');
    const { When, ...others } = stats();
    expect(When).toMatch(/0?9:30/);
    expect(others).toEqual({
      'Distance': '62.5 km', 'Avg speed': '25 km/h', 'Ride type': 'Mountain bike', 'Elevation gain': '850 m',
    });
    const link = fixture.nativeElement.querySelector('.route-link');
    expect(link.href).toBe('https://www.strava.com/routes/1');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer nofollow');
  });

  it('has a route section after the description if there is a route', () => {
    const section = () => fixture.nativeElement.querySelector('.detail-main ride-route');
    open(details);
    expect(section().textContent).toContain('Open the route on strava.com');
    open({ ...details, route_url: '', route_polyline: [] });
    expect(section().querySelector('route-map')).not.toBeNull();
    open({ ...details, route_url: '' });
    expect(section()).toBeNull();
  });

  it('says when all speeds are welcome', () => {
    open({ ...details, avg_speed_kmh: 0, all_speeds: true });
    expect(stats()['Avg speed']).toBe('All speeds welcome');
  });

  it('leaves out values that were not given', () => {
    open({ avg_speed_kmh: 0, all_speeds: false, ride_type: 'road', elevation_gain_m: 0, route_url: '' }, 0);
    expect(Object.keys(stats())).toEqual(['When', 'Ride type']);
  });

  it('works without the ride details', () => {
    open(undefined);
    expect(Object.keys(stats())).toEqual(['When', 'Distance']);
    expect(fixture.nativeElement.querySelector('.btn-attend')).not.toBeNull();
  });

  it('only links to web addresses', () => {
    for (const route_url of ['javascript:alert(1)', 'data:text/html,hi', '/ride/1', 'strava.com/routes/1']) {
      open({ ...details, route_url });
      expect(fixture.nativeElement.querySelector('.route-link')).withContext(route_url).toBeNull();
    }
  });

  it('sends a run to the run page', () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport: 'run' } })));
    TestBed.createComponent(RideDetailComponent).detectChanges();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7', { replaceUrl: true });
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('goes home if the ride cannot be loaded', () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 500, error: { error: 'failed to load ride' } })));
    TestBed.createComponent(RideDetailComponent).detectChanges();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
  });
});
