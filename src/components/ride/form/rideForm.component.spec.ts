import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event } from '../../../models/event.model';
import { RideFormComponent } from './rideForm.component';

describe('RideFormComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let fixture: ComponentFixture<RideFormComponent>;
  let component: RideFormComponent;

  const savedRide = (overrides: Partial<Event> = {}): Event => ({
    ...new Event(),
    id: 7,
    sport: 'ride',
    name: 'Sunday loop',
    creator_id: 1,
    start_time: '2099-07-01T09:30:00+02:00',
    timezone: 'Europe/Madrid',
    location: { lat: 40.4, long: -3.7 },
    options: [{ id: 3, text: 'Long route' }],
    ride: { avg_speed_kmh: 25, all_speeds: false, ride_type: 'gravel', elevation_gain_m: 0, route_url: '' },
    ...overrides,
  });

  function open(id?: string): void {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } });
    fixture = TestBed.createComponent(RideFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillRequired(): void {
    component.event!.name = 'Sunday loop';
    component.event!.location = { lat: 40.4, long: -3.7 };
    component.event!.start_time_local = '2099-07-01T09:30';
    component.ride.ride_type = 'road';
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['createEvent', 'getEvent', 'updateEvent']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventCreated', 'eventEdited', 'createEventAbandoned']);
    TestBed.configureTestingModule({
      imports: [RideFormComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { getUser: () => ({ db_id: 1 }), isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  describe('creating', () => {
    beforeEach(() => open());

    it('saves the ride, reports it and opens it', () => {
      api.createEvent.and.returnValue(of({ event: { id: 9 } }));
      fillRequired();
      component.ride.route_url = ' https://www.strava.com/routes/1 ';
      component.onSubmit();

      const [event, options, sport] = api.createEvent.calls.mostRecent().args;
      expect(sport).toBe('ride');
      expect(options).toEqual([]);
      expect(event.ride).toEqual({ avg_speed_kmh: null, all_speeds: false, ride_type: 'road', elevation_gain_m: null, route_url: 'https://www.strava.com/routes/1' });
      expect(metrics.eventCreated).toHaveBeenCalledWith(9, 'ride');
      expect(router.navigate).toHaveBeenCalledWith(['/ride', 9]);
      fixture.destroy();
      expect(metrics.createEventAbandoned).not.toHaveBeenCalled();
    });

    it('does not send a disabled speed when all speeds are welcome', () => {
      api.createEvent.and.returnValue(of({ event: { id: 9 } }));
      fillRequired();
      component.ride.avg_speed_kmh = 3;
      component.ride.all_speeds = true;
      component.onSubmit();
      expect(api.createEvent.calls.mostRecent().args[0].ride?.avg_speed_kmh).toBeNull();
    });

    it('checks the ride details before sending', () => {
      const cases: [Partial<RideFormComponent['ride']>, RegExp][] = [
        [{ ride_type: '' }, /ride type/],
        [{ avg_speed_kmh: 4 }, /speed/],
        [{ avg_speed_kmh: 61 }, /speed/],
        [{ elevation_gain_m: -1 }, /Elevation/],
        [{ elevation_gain_m: 10001 }, /Elevation/],
        [{ route_url: 'www.strava.com/routes/1' }, /Route link/],
        [{ route_url: 'javascript:alert(1)' }, /Route link/],
      ];
      fillRequired();
      const valid = component.ride;
      for (const [invalid, message] of cases) {
        component.ride = { ...valid, ...invalid };
        component.onSubmit();
        expect(component.error).withContext(JSON.stringify(invalid)).toMatch(message);
      }
      expect(api.createEvent).not.toHaveBeenCalled();
    });

    it('sends one request when submitted twice before the response', () => {
      api.createEvent.and.returnValue(new Subject());
      fillRequired();
      component.onSubmit();
      component.onSubmit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
    });

    it('shows errors from the API', () => {
      api.createEvent.and.returnValue(throwError(() => ({ status: 400, error: { error: 'start time must be in the future' } })));
      fillRequired();
      component.onSubmit();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.form-error').textContent).toContain('start time must be in the future');
      expect(component.loading).toBeFalse();
    });

    it('reports an abandoned ride', () => {
      component.event!.name = 'Sunday loop';
      fixture.destroy();
      expect(metrics.createEventAbandoned).toHaveBeenCalledWith({ sport: 'ride', filled_name: true, filled_location: false, filled_time: false });
    });
  });

  describe('editing', () => {
    it('fills the form and keeps the details when saving', () => {
      api.getEvent.and.returnValue(of(savedRide()));
      api.updateEvent.and.returnValue(of(savedRide()));
      open('7');
      expect(api.getEvent).toHaveBeenCalledWith(7, 'ride');
      expect(component.fields.startTime).toBe('09:30');
      component.onSubmit();

      const [id, event, options, sport] = api.updateEvent.calls.mostRecent().args;
      expect([id, options, sport]).toEqual([7, ['Long route'], 'ride']);
      expect(event.start_time_local).toBe('2099-07-01T09:30');
      expect(event.ride).toEqual({ avg_speed_kmh: 25, all_speeds: false, ride_type: 'gravel', elevation_gain_m: null, route_url: '' });
      expect(metrics.eventEdited).toHaveBeenCalledWith(7, 'ride');
      expect(router.navigate).toHaveBeenCalledWith(['/ride', 7]);
    });

    it('does not allow editing when the details are missing', () => {
      api.getEvent.and.returnValue(of(savedRide({ ride: undefined })));
      open('7');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain("couldn't load this ride's details");

      api.getEvent.and.returnValue(of(savedRide()));
      fixture.nativeElement.querySelector('.btn-submit').click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    for (const [who, overrides] of Object.entries({
      'a non-creator': { creator_id: 2 },
      'the creator of a past ride': { start_time: '2020-01-01T09:00:00Z' },
    })) {
      it(`sends ${who} to the ride page`, () => {
        api.getEvent.and.returnValue(of(savedRide(overrides)));
        open('7');
        expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 7]);
        expect(component.event).toBeUndefined();
      });
    }

    it("sends a run to the run's edit page", () => {
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport: 'run' } })));
      open('7');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/run', 7, 'edit'], { replaceUrl: true });
    });
  });
});
