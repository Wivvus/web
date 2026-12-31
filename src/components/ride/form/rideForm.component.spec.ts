import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Location } from '@angular/common';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, plainOption } from '../../../models/event.model';
import { RideFormComponent } from './rideForm.component';

describe('RideFormComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let auth: jasmine.SpyObj<AuthService>;
  let location: jasmine.SpyObj<Location>;
  let fixture: ComponentFixture<RideFormComponent>;
  let component: RideFormComponent;

  const longRoute = { ...plainOption(), id: 3, text: 'Long route' };
  const savedRide = (overrides: Partial<Event> = {}): Event => ({
    ...new Event(),
    id: 7,
    sport: 'ride',
    name: 'Sunday loop',
    creator_id: 1,
    start_time: '2099-07-01T09:30:00+02:00',
    timezone: 'Europe/Madrid',
    location: { lat: 40.4, long: -3.7 },
    sign_up_options: [longRoute],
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
    api = jasmine.createSpyObj('ApiService', ['createEvent', 'getEvent', 'updateEvent', 'parseGpx', 'uploadGpx', 'deleteGpx', 'updateEventAsAdmin', 'uploadGpxAsAdmin', 'deleteGpxAsAdmin']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventEdited', 'createEventAbandoned']);
    auth = jasmine.createSpyObj('AuthService', ['getUser', 'isAuthenticated', 'logout']);
    auth.getUser.and.returnValue({ email: '', name: 'Ana', picture: '', sub: '1', db_id: 1 });
    auth.isAuthenticated.and.returnValue(true);
    location = jasmine.createSpyObj('Location', ['replaceState', 'getState']);
    TestBed.configureTestingModule({
      imports: [RideFormComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: auth },
        { provide: Location, useValue: location },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  describe('creating', () => {
    beforeEach(() => open());

    it('saves the ride and opens it', () => {
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
      fillRequired();
      component.ride.route_url = ' https://www.strava.com/routes/1 ';
      component.onSubmit();

      const [event, sport] = api.createEvent.calls.mostRecent().args;
      expect(sport).toBe('ride');
      expect(event.sign_up_options).toEqual([plainOption()]);
      expect(event.ride).toEqual({ avg_speed_kmh: null, all_speeds: false, ride_type: 'road', elevation_gain_m: null, route_url: 'https://www.strava.com/routes/1' });
      expect(router.navigate).toHaveBeenCalledWith(['/ride', 9]);
      fixture.destroy();
      expect(metrics.createEventAbandoned).not.toHaveBeenCalled();
    });

    it('does not send a disabled speed when all speeds are welcome', () => {
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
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

    it('says what the ride page will show for the link, without blocking it', async () => {
      await fixture.whenStable();
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
      const hint = () => fixture.nativeElement.querySelector('#route_url_hint').textContent;
      const type = (link: string): void => {
        const input = fixture.nativeElement.querySelector('#route_url');
        input.value = link;
        input.dispatchEvent(new CustomEvent('input'));
        fixture.detectChanges();
      };
      expect(hint()).toBe('');
      type('https://www.komoot.com/de-de/tour/1');
      expect(hint()).toContain('offer to show its map from Komoot');
      type('https:/');
      expect(hint()).toBe('');
      type('https://strava.app.link/abc');
      expect(hint()).toContain('will show this link without a map');

      fillRequired();
      component.onSubmit();
      expect(api.createEvent.calls.mostRecent().args[0].ride?.route_url).toBe('https://strava.app.link/abc');
    });

    it('sends one request when submitted twice before the response', () => {
      api.createEvent.and.returnValue(new Subject());
      fillRequired();
      component.onSubmit();
      component.onSubmit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
    });

    it('keeps its creation key when trying again, and uploads the route once the ride is saved', () => {
      api.createEvent.and.returnValue(throwError(() => ({ status: 0 })));
      api.uploadGpx.and.returnValue(of({} as any));
      fillRequired();
      const file = new File(['<gpx/>'], 'loop.gpx');
      spyOnProperty(component.routeFile, 'change').and.returnValue(file);
      component.onSubmit();
      expect(component.error).toBe('Failed to create ride. Please try again.');
      expect(api.uploadGpx).not.toHaveBeenCalled();
      const key = api.createEvent.calls.mostRecent().args[2];
      expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);

      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
      component.ride.ride_type = 'gravel';
      component.onSubmit();
      expect(api.createEvent.calls.mostRecent().args[2]).toBe(key);
      expect(api.uploadGpx).toHaveBeenCalledOnceWith(9, file);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
    });

    it('uses a new creation key each time the form is opened', () => {
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
      const submitKey = () => {
        fillRequired();
        component.onSubmit();
        return api.createEvent.calls.mostRecent().args[2];
      };
      const key = submitKey();
      component = TestBed.createComponent(RideFormComponent).componentInstance;
      component.ngOnInit();
      component.fields = fixture.componentInstance.fields;
      component.routeFile = fixture.componentInstance.routeFile;
      expect(submitKey()).not.toBe(key);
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
    it('keeps the limit, or changes it', () => {
      api.getEvent.and.returnValue(of(savedRide({ sign_up_options: [{ ...longRoute, max_attendees: 8 }] })));
      api.updateEvent.and.returnValue(of(savedRide()));
      open('7');
      component.onSubmit();
      expect(api.updateEvent.calls.mostRecent().args[1].sign_up_options[0].max_attendees).toBe(8);
      component.loading = false;
      component.fields.rows[0].max = '1';
      component.onSubmit();
      expect(component.error).toContain('between 2 and 10000');
      component.fields.rows[0].max = '';
      component.onSubmit();
      expect(api.updateEvent.calls.mostRecent().args[1].sign_up_options[0].max_attendees).toBeNull();
      expect(api.updateEvent).toHaveBeenCalledTimes(2);
    });

    it('fills the form and keeps the details when saving', () => {
      api.getEvent.and.returnValue(of(savedRide()));
      api.updateEvent.and.returnValue(of(savedRide()));
      open('7');
      expect(api.getEvent).toHaveBeenCalledWith(7, 'ride');
      expect(component.fields.startTime).toBe('09:30');
      component.onSubmit();

      const [id, event, sport] = api.updateEvent.calls.mostRecent().args;
      expect([id, event.sign_up_options, sport]).toEqual([7, [longRoute], 'ride']);
      expect([event.start_time, event.start_time_local]).toEqual(['2099-07-01T09:30:00+02:00', '']);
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
      'the creator of a past ride': { start_time: '2020-01-01T10:00:00+01:00' },
    })) {
      it(`sends ${who} to the ride page`, () => {
        api.getEvent.and.returnValue(of(savedRide(overrides)));
        open('7');
        expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 7]);
        expect(component.event).toBeUndefined();
      });
    }

    for (const sport of ['run', 'padel']) {
      it(`sends a ${sport} event to its own edit page`, () => {
        api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport } })));
        open('7');
        expect(router.navigate).toHaveBeenCalledOnceWith([`/${sport}`, 7, 'edit'], { replaceUrl: true });
      });
    }
  });

  describe('in the admin panel', () => {
    const list = { queryParamsHandling: 'preserve' as const, replaceUrl: true };
    const past = savedRide({ creator_id: 2, start_time: '2020-07-01T09:30:00+02:00' });
    const file = new File(['<gpx/>'], 'loop.gpx');

    beforeEach(() => {
      api.getEvent.and.returnValue(of(past));
      api.updateEventAsAdmin.and.returnValue(of(past));
      Object.assign(router, { url: '/admin/ride/7/edit?page=2' });
      TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), data: { admin: true } } } });
      fixture = TestBed.createComponent(RideFormComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    afterEach(() => {
      for (const ordinary of [api.updateEvent, api.uploadGpx, api.deleteGpx, metrics.eventEdited]) expect(ordinary).not.toHaveBeenCalled();
    });

    it("saves someone else's past ride with its date, and returns to the list", () => {
      component.onSubmit();
      const [id, event, sport] = api.updateEventAsAdmin.calls.mostRecent().args;
      expect([id, event.start_time, event.start_time_local, event.sign_up_options, sport]).toEqual([7, '2020-07-01T09:30:00+02:00', '', [longRoute], 'ride']);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });

      component.loading = false;
      component.fields.startTime = '10:00';
      component.fields.onDateTimeChange();
      component.onSubmit();
      expect(api.updateEventAsAdmin.calls.mostRecent().args[1].start_time_local).toBe('2020-07-01T10:00');
    });

    it('returns to the list without saving', () => {
      component.goBack();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });
    });

    it('uploads and removes the route', () => {
      const change = spyOnProperty(component.routeFile, 'change').and.returnValue(file);
      api.uploadGpxAsAdmin.and.returnValue(of({} as any));
      component.onSubmit();
      expect(api.uploadGpxAsAdmin).toHaveBeenCalledOnceWith(7, file);
      expect(router.navigate).toHaveBeenCalledTimes(1);

      component.loading = false;
      change.and.returnValue('remove');
      api.deleteGpxAsAdmin.and.returnValue(of({}));
      component.onSubmit();
      expect(api.deleteGpxAsAdmin).toHaveBeenCalledOnceWith(7);
      expect(router.navigate).toHaveBeenCalledTimes(2);
    });

    it('notices that admin access ended, for the ride and its route', () => {
      const ended = jasmine.createSpy('ended');
      TestBed.inject(AdminService).accessEnded.subscribe(ended);
      const refused = () => throwError(() => ({ status: 403, error: { error: 'admin access required' } }));
      api.updateEventAsAdmin.and.returnValue(refused());
      component.onSubmit();
      expect(ended).toHaveBeenCalledTimes(1);

      api.updateEventAsAdmin.and.returnValue(of(past));
      spyOnProperty(component.routeFile, 'change').and.returnValue(file);
      api.uploadGpxAsAdmin.and.returnValue(refused());
      component.onSubmit();
      expect(ended).toHaveBeenCalledTimes(2);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('returns to the form after logging in again', () => {
      api.updateEventAsAdmin.and.returnValue(throwError(() => ({ status: 401, error: {} })));
      component.onSubmit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.searchParams.get('returnUrl')).toBe('/admin/ride/7/edit?page=2');
      expect(url.searchParams.get('message')).toContain('your changes were not saved');
    });
  });

  describe('with a GPX file', () => {
    const file = new File(['<gpx/>'], 'loop.gpx');
    const uploaded = (): Event => savedRide({ ride: { ...savedRide().ride!, route_polyline: [[[41, 2], [42, 3]]] } });
    const text = (): string => { fixture.detectChanges(); return fixture.nativeElement.textContent; };

    function choose(chosen = file): void {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
      const files = new DataTransfer();
      files.items.add(chosen);
      input.files = files.files;
      input.dispatchEvent(new CustomEvent('change'));
      fixture.detectChanges();
    }

    function press(label: string): void {
      fixture.detectChanges();
      const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
      buttons.find(b => b.textContent!.trim() === label)!.click();
      fixture.detectChanges();
    }

    function openEdit(event: Event): void {
      api.getEvent.and.returnValue(of(event));
      api.updateEvent.and.returnValue(of(event));
      open('7');
    }

    function openNew(): void {
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: [plainOption()] } }));
      open();
      fillRequired();
    }

    beforeEach(() => api.parseGpx.and.returnValue(of({ distance_km: 42.3, elevation_gain_m: 510, polyline: [] })));

    it('uploads the file after creating the ride, once', () => {
      const upload = new Subject<any>();
      api.uploadGpx.and.returnValue(upload);
      openNew();
      choose();
      expect(api.createEvent).not.toHaveBeenCalled();
      expect(api.uploadGpx).not.toHaveBeenCalled();

      component.onSubmit();
      component.onSubmit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
      expect(api.createEvent.calls.mostRecent().args[0].distance_km).toBe(42.3);
      expect(api.uploadGpx).toHaveBeenCalledOnceWith(9, file);
      expect(text()).toContain('Your ride is saved.');
      expect(router.navigate).not.toHaveBeenCalled();
      upload.next({});
      expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
    });

    it('does not upload the file when creating the ride fails', () => {
      openNew();
      api.createEvent.and.returnValue(throwError(() => ({ status: 500, error: { error: 'failed to save ride' } })));
      choose();
      component.onSubmit();
      expect(api.uploadGpx).not.toHaveBeenCalled();
      expect(text()).toContain('failed to save ride');
      expect(component.routeFile.change).toBe(file);
    });

    it('retries only the upload when the ride was already created', () => {
      openNew();
      choose();
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 503, error: { error: 'too many GPX files' } })));
      component.onSubmit();
      expect(text()).toContain('Your ride was saved, but the route was not uploaded: too many GPX files.');
      expect(location.replaceState).toHaveBeenCalledOnceWith('/ride/9/edit');

      api.uploadGpx.and.returnValue(of({} as any));
      press('Try again');
      expect(api.createEvent).toHaveBeenCalledTimes(1);
      expect(api.updateEvent).not.toHaveBeenCalled();
      expect(api.uploadGpx).toHaveBeenCalledTimes(2);
      expect(metrics.eventEdited).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
    });

    it('updates the created ride when it was changed before retrying', () => {
      openNew();
      choose();
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 500 })));
      component.onSubmit();
      api.updateEvent.and.returnValue(of(savedRide({ id: 9 })));
      component.event!.name = 'Monday loop';
      component.onSubmit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
      expect(api.updateEvent.calls.mostRecent().args.slice(0, 1)).toEqual([9]);
      expect(api.updateEvent.calls.mostRecent().args[1].name).toBe('Monday loop');
      expect(api.uploadGpx).toHaveBeenCalledTimes(2);
    });

    it('keeps the options that were just saved when they are changed before retrying', () => {
      openNew();
      choose();
      const options = [{ ...plainOption(), text: 'Short' }, { ...plainOption(), text: 'Long', max_attendees: 5 }];
      component.fields.addOption();
      component.fields.rows.forEach((row, i) => Object.assign(row, { text: options[i].text, max: i ? '5' : '' }));
      api.createEvent.and.returnValue(of({ event: { id: 9, sign_up_options: options.map((option, i) => ({ ...option, id: 31 + i })) } }));
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 500 })));
      component.onSubmit();
      component.onSubmit();
      expect(api.updateEvent).not.toHaveBeenCalled();

      component.fields.rows[1].text = 'Very long';
      api.updateEvent.and.returnValue(of(savedRide({ id: 9, sign_up_options: [{ ...options[0], id: 31 }, { ...options[1], id: 32, text: 'Very long' }] })));
      component.onSubmit();
      expect(api.updateEvent.calls.mostRecent().args[1].sign_up_options.map(({ id, text }) => [id, text])).toEqual([[31, 'Short'], [32, 'Very long']]);
    });

    it('keeps an option that was just added to an existing ride when it is changed before retrying', () => {
      const added = { ...plainOption(), text: 'Short' };
      openEdit(savedRide());
      choose();
      component.fields.addOption();
      component.fields.rows[1].text = added.text;
      api.updateEvent.and.returnValue(of(savedRide({ sign_up_options: [longRoute, { ...added, id: 32 }] })));
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 500 })));
      component.onSubmit();
      const sent = () => api.updateEvent.calls.mostRecent().args[1].sign_up_options.map(({ id, text }) => [id, text]);
      expect(sent()).toEqual([[3, 'Long route'], [null, 'Short']]);

      component.fields.rows[1].text = 'Very short';
      component.onSubmit();
      expect(api.updateEvent).toHaveBeenCalledTimes(2);
      expect(sent()).toEqual([[3, 'Long route'], [32, 'Very short']]);
    });

    it('can carry on without the file', () => {
      openNew();
      choose();
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 503, error: { error: 'busy' } })));
      component.onSubmit();
      press('Continue without the file');
      expect(api.uploadGpx).toHaveBeenCalledTimes(1);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
    });

    it('does not report a saved ride as abandoned, or navigate after leaving', () => {
      const upload = new Subject<any>();
      api.uploadGpx.and.returnValue(upload);
      openNew();
      choose();
      component.onSubmit();
      fixture.destroy();
      upload.error({ status: 401 });
      expect(metrics.createEventAbandoned).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
      expect(auth.logout).not.toHaveBeenCalled();
      expect(location.replaceState).not.toHaveBeenCalled();
    });

    it('asks to log in again when the login has expired before the upload', () => {
      openNew();
      choose();
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 401, error: { error: 'expired' } })));
      component.onSubmit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.pathname).toBe('/login');
      expect(url.searchParams.get('returnUrl')).toBe('/ride/9/edit');
      expect(url.searchParams.get('message')).toContain('Your ride was saved, but the route was not uploaded');
    });

    it('asks to log in again when the login has expired before saving the ride', () => {
      openNew();
      api.createEvent.and.returnValue(throwError(() => ({ status: 401 })));
      component.onSubmit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.searchParams.get('returnUrl')).toBe('/ride/create');
      expect(url.searchParams.get('message')).toContain('your ride was not saved');
    });

    it('waits for the file to be checked before saving', () => {
      const check = new Subject<any>();
      api.parseGpx.and.returnValue(check);
      openNew();
      choose();
      component.onSubmit();
      expect(api.createEvent).not.toHaveBeenCalled();
      expect(text()).toContain('still being checked');
      check.next({ distance_km: 42.3, elevation_gain_m: 510, polyline: [] });
      expect(text()).not.toContain('still being checked');
    });

    it('does not send the route lines back when saving', () => {
      openEdit(uploaded());
      expect(text()).toContain('This ride has an uploaded route.');
      component.onSubmit();
      expect(JSON.stringify(api.updateEvent.calls.mostRecent().args)).not.toContain('route_polyline');
      expect(api.uploadGpx).not.toHaveBeenCalled();
      expect(api.deleteGpx).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 7]);
    });

    it('removes the saved route only after saving', () => {
      openEdit(uploaded());
      press('Remove route');
      expect(text()).toContain('will be removed when you save');
      expect(api.deleteGpx).not.toHaveBeenCalled();
      api.deleteGpx.and.returnValue(throwError(() => ({ status: 403, error: { error: 'not the event creator' } })));
      component.onSubmit();
      expect(text()).toContain('Your ride was saved, but the route was not removed');
      api.deleteGpx.and.returnValue(of({}));
      press('Try again');
      expect(api.updateEvent).toHaveBeenCalledTimes(1);
      expect(api.deleteGpx.calls.allArgs()).toEqual([[7], [7]]);
      expect(metrics.eventEdited).toHaveBeenCalledTimes(1);
    });

    it('saves the start time again only if it changed after a failed upload', () => {
      openEdit(savedRide());
      choose();
      api.uploadGpx.and.returnValue(throwError(() => ({ status: 503, error: { error: 'busy' } })));
      const setTime = (time: string) => {
        component.fields.startTime = time;
        component.fields.onDateTimeChange();
        component.onSubmit();
      };
      const sent = () => api.updateEvent.calls.allArgs().map(([, event]) => event.start_time_local);
      setTime('10:00');
      setTime('10:00');
      expect(sent()).toEqual(['2099-07-01T10:00']);
      setTime('09:30');
      setTime('09:30');
      expect(sent()).toEqual(['2099-07-01T10:00', '']);
      expect(api.updateEvent.calls.mostRecent().args[1].start_time).toBe('2099-07-01T09:30:00+02:00');
      expect(api.uploadGpx).toHaveBeenCalledTimes(4);
    });

    it('replaces the saved route after saving', () => {
      openEdit(uploaded());
      choose();
      expect(text()).toContain('It will replace the current route when you save.');
      api.uploadGpx.and.returnValue(of({} as any));
      component.onSubmit();
      expect(api.uploadGpx).toHaveBeenCalledOnceWith(7, file);
      expect(api.deleteGpx).not.toHaveBeenCalled();
    });

    describe('when it is not known what is stored', () => {
      const lost = () => throwError(() => ({ status: 0, error: {} }));
      const refused = () => throwError(() => ({ status: 403, error: { error: 'this ride has already taken place' } }));
      const another = new File(['<gpx/>'], 'other.gpx');
      const labels = (): string[] => [...fixture.nativeElement.querySelectorAll('.route-file-actions button, .route-error-actions button')].map((b: HTMLElement) => b.textContent!.trim());

      function expectNoClaims(): void {
        expect(text()).toContain("We don't know which route this ride has now, if any.");
        expect(text()).not.toMatch(/No file chosen|has an uploaded route|current route|was not uploaded|was not removed|Continue without|Replace route/);
      }

      function loseUpload(): void {
        api.uploadGpx.and.returnValue(lost());
        choose();
        component.onSubmit();
        expectNoClaims();
        expect(text()).toContain("Your ride was saved, but we don't know if the route was uploaded: please check your connection");
      }

      it('removes a new route when giving up on it in the error', () => {
        openNew();
        loseUpload();
        expect(labels()).toEqual(['Choose another file', 'Remove any uploaded route', 'Try again', 'Remove any uploaded route']);
        api.deleteGpx.and.returnValue(of({}));
        component.skipRoute();
        expect(api.deleteGpx).toHaveBeenCalledOnceWith(9);
        expect(api.createEvent).toHaveBeenCalledTimes(1);
        expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
      });

      it('removes a new route when giving up on it in the route section', () => {
        openNew();
        loseUpload();
        press('Remove any uploaded route');
        expectNoClaims();
        expect(text()).toContain('Any uploaded route will be removed when you save.');
        expect(labels()).toEqual(['Choose GPX file']);
        expect(api.deleteGpx).not.toHaveBeenCalled();
        api.deleteGpx.and.returnValue(of({}));
        component.onSubmit();
        expect(api.deleteGpx).toHaveBeenCalledOnceWith(9);
      });

      it('stays when removing the route after giving up fails too', () => {
        openNew();
        loseUpload();
        for (const failure of [refused, lost]) {
          api.deleteGpx.and.returnValue(failure());
          component.skipRoute();
          expectNoClaims();
          expect(text()).toContain('Your ride was saved, but a route may still be public');
          expect(labels()).toEqual(['Choose GPX file', 'Try again']);
          expect(router.navigate).not.toHaveBeenCalled();
        }
        api.deleteGpx.and.returnValue(of({}));
        press('Try again');
        expect(api.deleteGpx).toHaveBeenCalledTimes(3);
        expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 9]);
      });

      it('offers to retry, remove or leave the route when it was being replaced', () => {
        const offers = ['Choose another file', 'Remove any uploaded route', 'Try again', 'Remove any uploaded route', 'Leave it and open the ride'];
        openEdit(uploaded());
        loseUpload();
        expect(labels()).toEqual(offers);
        press('Try again');
        expect(api.uploadGpx).toHaveBeenCalledTimes(2);
        expect(labels()).toEqual(offers);
        api.deleteGpx.and.returnValue(of({}));
        component.skipRoute();
        expect(api.deleteGpx).toHaveBeenCalledOnceWith(7);
      });

      it('sends nothing about the route when leaving it', () => {
        openEdit(uploaded());
        loseUpload();
        component.event!.name = 'Monday loop';
        press('Leave it and open the ride');
        expect(api.updateEvent).toHaveBeenCalledTimes(2);
        expect(api.uploadGpx).toHaveBeenCalledTimes(1);
        expect(api.deleteGpx).not.toHaveBeenCalled();
        expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 7]);
      });

      it('still does not know after an ordinary error', () => {
        openNew();
        loseUpload();
        api.uploadGpx.and.returnValue(refused());
        press('Try again');
        expectNoClaims();
        expect(text()).toContain("we don't know if the route was uploaded: this ride has already taken place.");
        api.deleteGpx.and.returnValue(of({}));
        component.skipRoute();
        expect(api.deleteGpx).toHaveBeenCalledOnceWith(9);
      });

      it('still does not know after choosing another file, good or bad', () => {
        openNew();
        loseUpload();
        choose(another);
        expectNoClaims();
        expect(labels()).toEqual(['Choose another file', 'Remove any uploaded route']);
        api.parseGpx.and.returnValue(throwError(() => ({ status: 400, error: { error: 'file is not valid GPX' } })));
        choose();
        expectNoClaims();
        api.uploadGpx.and.returnValue(of({} as any));
        component.onSubmit();
        expect(api.uploadGpx.calls.mostRecent().args).toEqual([9, another]);
      });

      it('does not claim to know after an unclear removal', () => {
        openEdit(uploaded());
        press('Remove route');
        api.deleteGpx.and.returnValue(lost());
        component.onSubmit();
        expectNoClaims();
        expect(text()).toContain('Your ride was saved, but a route may still be public');
        expect(labels()).toEqual(['Choose GPX file', 'Try again', 'Leave it and open the ride']);
      });

      it('does not claim to know when the login has expired since', () => {
        openNew();
        loseUpload();
        api.uploadGpx.and.returnValue(throwError(() => ({ status: 401, error: { error: 'expired' } })));
        press('Try again');
        const message = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost').searchParams.get('message');
        expect(message).toContain("we don't know if the route was uploaded");
      });

      it('only trusts responses from the API that rule out a change', () => {
        const cases: [any, boolean][] = [
          [{ status: 502, error: '<html>' }, true],
          [{ status: 504, error: null }, true],
          [{ status: 503, error: '<html>' }, true],
          [{ status: 500, error: { error: 'failed to save GPX file' } }, true],
          [{ status: 503, error: { error: 'too many GPX files' } }, false],
          [{ status: 400, error: { error: 'file is not valid GPX' } }, false],
        ];
        openEdit(uploaded());
        choose();
        for (const [response, unknown] of cases) {
          component.routeUnknown = false;
          api.uploadGpx.and.returnValue(throwError(() => response));
          component.onSubmit();
          expect(component.routeUnknown).withContext(JSON.stringify(response)).toBe(unknown);
        }
      });
    });

    it('logs in again after a refused check only when asked', () => {
      api.parseGpx.and.returnValue(throwError(() => ({ status: 401, error: { error: 'expired' } })));
      openEdit(savedRide());
      choose();
      expect(text()).toContain('unsaved changes to this ride will be lost');
      expect(auth.logout).not.toHaveBeenCalled();
      press('Log in');
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect([url.pathname, url.searchParams.get('returnUrl')]).toEqual(['/login', '/ride/7/edit']);
    });
  });
});
