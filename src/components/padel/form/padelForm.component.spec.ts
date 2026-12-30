import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, PadelDetails } from '../../../models/event.model';
import { PadelFormComponent } from './padelForm.component';

describe('PadelFormComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let auth: jasmine.SpyObj<AuthService>;
  let fixture: ComponentFixture<PadelFormComponent>;
  let component: PadelFormComponent;

  const details: PadelDetails = { level: 'intermediate', duration_minutes: 90, court_booked: false, court_payment: true, court_cost: '€6 each' };
  const saved = (overrides: Partial<Event> = {}): Event => ({
    ...new Event(),
    id: 7,
    sport: 'padel',
    name: 'Doubles',
    creator_id: 1,
    start_time: '2099-07-01T09:30:00+02:00',
    timezone: 'Europe/Madrid',
    location: { lat: 40.4, long: -3.7 },
    options: [{ id: 3, text: 'Left side' }],
    padel: details,
    ...overrides,
  });

  async function open(id?: string, data = {}): Promise<void> {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}), data } } });
    fixture = TestBed.createComponent(PadelFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  const field = <T extends HTMLElement = HTMLInputElement>(selector: string) => el().querySelector<T>(selector)!;
  const errorText = () => el().querySelector('.form-error')?.textContent ?? '';

  function fill(selector: string, value: string, type = 'input'): void {
    field(selector).value = value;
    field(selector).dispatchEvent(new CustomEvent(type));
    fixture.detectChanges();
  }

  function choose(label: string): void {
    const answer = Array.from(el().querySelectorAll<HTMLElement>('.answer')).find(({ textContent }) => textContent!.trim() === label)!;
    answer.click();
    fixture.detectChanges();
  }

  function submit(): void {
    field('button[type=submit]').click();
    fixture.detectChanges();
  }

  /** Everything except padel's own fields. */
  function fillShared(): void {
    component.event!.name = 'Doubles';
    component.event!.location = { lat: 40.4, long: -3.7 };
    component.event!.start_time_local = '2099-07-01T09:30';
  }

  function fillRequired(): void {
    fillShared();
    fill('#level', 'all', 'change');
    fill('#duration_minutes', '90');
    choose('Yes');
    choose('Nothing to pay');
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['createEvent', 'getEvent', 'updateEvent', 'updateEventAsAdmin']);
    api.createEvent.and.returnValue(of({ event: { id: 9 } }));
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventEdited', 'createEventAbandoned']);
    auth = jasmine.createSpyObj('AuthService', ['getUser', 'isAuthenticated', 'logout']);
    auth.getUser.and.returnValue({ email: '', name: 'Ana', picture: '', sub: '1', db_id: 1 });
    auth.isAuthenticated.and.returnValue(true);
    TestBed.configureTestingModule({
      imports: [PadelFormComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: auth },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  describe('creating', () => {
    beforeEach(() => open());

    it('starts without any answers, and without distance or pace', () => {
      expect(field('#level').value).toBe('');
      expect(field('#duration_minutes').value).toBe('');
      expect(el().querySelectorAll('input[type=radio]').length).toBe(4);
      expect(el().querySelectorAll('input[type=radio]:checked').length).toBe(0);
      expect(el().querySelector('#court_cost')).toBeNull();
      expect(el().querySelector('#distance_km, #pace_min_km, #avg_speed_kmh')).toBeNull();
      expect(Array.from(el().querySelectorAll('fieldset')).map(set => set.querySelector('legend')!.textContent))
        .toEqual(['Is a court booked?', 'Is there anything to pay towards the court?']);
    });

    it('asks for every detail in turn before sending', () => {
      fillShared();
      submit();
      expect(errorText()).toBe('Please choose a level.');
      fill('#level', 'beginner', 'change');
      submit();
      expect(errorText()).toContain('Length must be');
      fill('#duration_minutes', '60');
      submit();
      expect(errorText()).toBe('Please say whether a court is booked.');
      choose('No');
      submit();
      expect(errorText()).toBe('Please say whether there is anything to pay towards the court.');
      expect(api.createEvent).not.toHaveBeenCalled();
      choose('Something to pay');
      submit();
      expect(errorText()).toBe('');
      expect(api.createEvent.calls.mostRecent().args[0].padel)
        .toEqual({ level: 'beginner', duration_minutes: 60, court_booked: false, court_payment: true, court_cost: '' });
    });

    it('saves the event with its limit, and opens it', () => {
      fillRequired();
      fill('#max_attendees', '4');
      submit();
      const [event, options, sport] = api.createEvent.calls.mostRecent().args;
      expect([options, sport, event.max_attendees]).toEqual([[], 'padel', 4]);
      expect(event.padel).toEqual({ level: 'all', duration_minutes: 90, court_booked: true, court_payment: false, court_cost: '' });
      expect(router.navigate).toHaveBeenCalledOnceWith(['/padel', 9]);
      fixture.destroy();
      expect(metrics.createEventAbandoned).not.toHaveBeenCalled();
    });

    it('only accepts a length of 30 to 480 whole minutes', () => {
      fillRequired();
      for (const value of ['', '0', '29', '481', '90.5', '-60']) {
        fill('#duration_minutes', value);
        submit();
        expect(errorText()).withContext(value).toBe('Length must be a whole number of minutes between 30 and 480.');
      }
      expect(api.createEvent).not.toHaveBeenCalled();
      for (const value of ['30', '480']) {
        component.loading = false;
        fill('#duration_minutes', value);
        submit();
        expect(api.createEvent.calls.mostRecent().args[0].padel!.duration_minutes).toBe(Number(value));
      }
    });

    it('asks how much only if there is something to pay, and sends it trimmed', async () => {
      fillRequired();
      expect(el().querySelector('#court_cost')).toBeNull();
      choose('Something to pay');
      await fixture.whenStable();
      expect(field('#court_cost').maxLength).toBe(100);
      fill('#court_cost', ' €6 each ');
      submit();
      expect(api.createEvent.calls.mostRecent().args[0].padel).toEqual(jasmine.objectContaining({ court_payment: true, court_cost: '€6 each' }));
    });

    it('sends no cost after changing to nothing to pay', async () => {
      fillRequired();
      choose('Something to pay');
      await fixture.whenStable();
      fill('#court_cost', '€6 each');
      choose('Nothing to pay');
      expect(el().querySelector('#court_cost')).toBeNull();
      submit();
      expect(api.createEvent.calls.mostRecent().args[0].padel).toEqual(jasmine.objectContaining({ court_payment: false, court_cost: '' }));
    });

    it('limits the cost to 100 characters, counted as the API does', () => {
      fillRequired();
      choose('Something to pay');
      component.padel.court_cost = 'a'.repeat(101);
      submit();
      expect(errorText()).toBe('The court cost must be 100 characters or fewer.');
      expect(api.createEvent).not.toHaveBeenCalled();
      component.padel.court_cost = '🎾'.repeat(100);
      submit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
    });

    it('sends one request when submitted twice before the response', () => {
      api.createEvent.and.returnValue(new Subject());
      fillRequired();
      submit();
      expect(field<HTMLButtonElement>('button[type=submit]').disabled).toBeTrue();
      component.onSubmit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
    });

    it('keeps its creation key when trying again', () => {
      api.createEvent.and.returnValue(throwError(() => ({ status: 0 })));
      fillRequired();
      submit();
      expect(errorText()).toBe('Failed to create padel event. Please try again.');
      const key = api.createEvent.calls.mostRecent().args[3];
      expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
      api.createEvent.and.returnValue(of({ event: { id: 9 } }));
      submit();
      expect(api.createEvent.calls.mostRecent().args[3]).toBe(key);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/padel', 9]);
    });

    it("shows the API's reason for refusing", () => {
      api.createEvent.and.returnValue(throwError(() => ({ status: 400, error: { error: 'start time must be in the future' } })));
      fillRequired();
      submit();
      expect(errorText()).toBe('start time must be in the future');
      expect(component.loading).toBeFalse();
    });

    it('returns to the form after an expired login', () => {
      api.createEvent.and.returnValue(throwError(() => ({ status: 401, error: {} })));
      fillRequired();
      submit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.pathname).toBe('/login');
      expect(url.searchParams.get('returnUrl')).toBe('/padel/create');
      expect(url.searchParams.get('message')).toContain('your padel event was not saved');
    });

    it('reports an abandoned event', () => {
      component.event!.name = 'Doubles';
      fixture.destroy();
      expect(metrics.createEventAbandoned).toHaveBeenCalledOnceWith({ sport: 'padel', filled_name: true, filled_location: false, filled_time: false });
    });

    it('does not open the event if the person has left the page', () => {
      const answer = new Subject<any>();
      api.createEvent.and.returnValue(answer);
      fillRequired();
      submit();
      fixture.destroy();
      answer.next({ event: { id: 9 } });
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  describe('editing', () => {
    it('fills the form and keeps everything when saving', async () => {
      api.getEvent.and.returnValue(of(saved({ max_attendees: 8 })));
      api.updateEvent.and.returnValue(of(saved()));
      await open('7');
      expect(api.getEvent).toHaveBeenCalledOnceWith(7, 'padel');
      expect(['#level', '#duration_minutes', '#court_cost', '#start_time'].map(id => field(id).value)).toEqual(['intermediate', '90', '€6 each', '09:30']);
      expect(Array.from(el().querySelectorAll('.answer:has(:checked)')).map(answer => answer.textContent!.trim())).toEqual(['No', 'Something to pay']);
      submit();
      const [id, event, options, sport] = api.updateEvent.calls.mostRecent().args;
      expect([id, options, sport, event.max_attendees]).toEqual([7, ['Left side'], 'padel', 8]);
      expect([event.start_time, event.start_time_local]).toEqual(['2099-07-01T09:30:00+02:00', '']);
      expect(event.padel).toEqual(details);
      expect(metrics.eventEdited).toHaveBeenCalledOnceWith(7, 'padel');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/padel', 7]);

      component.loading = false;
      fill('#start_time', '10:00');
      submit();
      expect(api.updateEvent.calls.mostRecent().args[1].start_time_local).toBe('2099-07-01T10:00');
    });

    it('does not open with made-up answers when the details are missing', async () => {
      api.getEvent.and.returnValue(of(saved({ padel: undefined })));
      await open('7');
      expect(el().querySelector('form')).toBeNull();
      expect(errorText()).toContain("couldn't load this padel event's details");

      api.getEvent.and.returnValue(of(saved()));
      field('.btn-submit').click();
      fixture.detectChanges();
      expect(el().querySelector('form')).not.toBeNull();
      expect(errorText()).toBe('');
    });

    for (const [who, overrides] of Object.entries({
      'a non-creator': { creator_id: 2 },
      'the creator of a past event': { start_time: '2020-01-01T09:00:00Z' },
    })) {
      it(`sends ${who} to the event's page`, async () => {
        api.getEvent.and.returnValue(of(saved(overrides)));
        await open('7');
        expect(router.navigate).toHaveBeenCalledOnceWith(['/padel', 7]);
        expect(component.event).toBeUndefined();
      });
    }

    for (const [sport, target] of [['run', ['/run', 7, 'edit']], ['ride', ['/ride', 7, 'edit']]] as const) {
      it(`sends a ${sport} to its own edit page`, async () => {
        api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport } })));
        await open('7');
        expect(router.navigate).toHaveBeenCalledOnceWith([...target], { replaceUrl: true });
      });
    }

    it('goes home for an event that is gone', async () => {
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found' } })));
      await open('7');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
    });

    it('returns to the form after an expired login', async () => {
      api.getEvent.and.returnValue(of(saved()));
      api.updateEvent.and.returnValue(throwError(() => ({ status: 401, error: {} })));
      await open('7');
      submit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.searchParams.get('returnUrl')).toBe('/padel/7/edit');
      expect(url.searchParams.get('message')).toContain('your changes were not saved');
      expect(metrics.eventEdited).not.toHaveBeenCalled();
    });
  });

  describe('in the admin panel', () => {
    const list = { queryParamsHandling: 'preserve' as const, replaceUrl: true };
    const past = saved({ creator_id: 2, start_time: '2020-07-01T09:30:00+02:00' });

    beforeEach(async () => {
      api.getEvent.and.returnValue(of(past));
      api.updateEventAsAdmin.and.returnValue(of(past));
      Object.assign(router, { url: '/admin/padel/7/edit?page=2' });
      await open('7', { admin: true });
    });

    afterEach(() => {
      for (const ordinary of [api.updateEvent, metrics.eventEdited]) expect(ordinary).not.toHaveBeenCalled();
    });

    it("saves someone else's past event with its date, and returns to the list", () => {
      submit();
      const [id, event, options, sport] = api.updateEventAsAdmin.calls.mostRecent().args;
      expect([id, event.start_time, event.start_time_local, options, sport]).toEqual([7, '2020-07-01T09:30:00+02:00', '', ['Left side'], 'padel']);
      expect(event.padel).toEqual(details);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });

      component.loading = false;
      fill('#start_time', '10:00');
      submit();
      expect(api.updateEventAsAdmin.calls.mostRecent().args[1].start_time_local).toBe('2020-07-01T10:00');
    });

    it('returns to the list without saving', () => {
      component.goBack();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });
    });

    it('returns to the list if the event is gone', async () => {
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: {} })));
      component.load(7);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { message: "We couldn't find that padel event." } });
    });

    it('notices that admin access ended', () => {
      const ended = jasmine.createSpy('ended');
      TestBed.inject(AdminService).accessEnded.subscribe(ended);
      api.updateEventAsAdmin.and.returnValue(throwError(() => ({ status: 403, error: { error: 'admin access required' } })));
      submit();
      expect(ended).toHaveBeenCalledTimes(1);
      expect(errorText()).toBe('');
    });

    it('returns to the form after logging in again', () => {
      api.updateEventAsAdmin.and.returnValue(throwError(() => ({ status: 401, error: {} })));
      submit();
      const url = new URL(auth.logout.calls.mostRecent().args[0]!, 'http://localhost');
      expect(url.searchParams.get('returnUrl')).toBe('/admin/padel/7/edit?page=2');
      expect(url.searchParams.get('message')).toContain('your changes were not saved');
    });
  });
});
