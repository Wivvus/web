import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, PadelDetails, plainOption } from '../../../models/event.model';
import { PadelFormComponent } from './padelForm.component';

describe('PadelFormComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let auth: jasmine.SpyObj<AuthService>;
  let fixture: ComponentFixture<PadelFormComponent>;
  let component: PadelFormComponent;

  const details: PadelDetails = {
    all_levels: false, level_min: 3.4, level_max: 4, duration_minutes: 90,
    court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', currency: 'EUR',
  };
  const left = { id: 3, text: 'Left side', max_attendees: 4, price_per_player: 6.5, attendee_count: 2 };
  const watch = { ...plainOption(), id: 4, text: 'Just to watch' };
  const saved = (overrides: Partial<Event> = {}): Event => ({
    ...new Event(),
    id: 7,
    sport: 'padel',
    name: 'Doubles',
    creator_id: 1,
    start_time: '2099-07-01T09:30:00+02:00',
    timezone: 'Europe/Madrid',
    location: { lat: 40.4, long: -3.7 },
    sign_up_options: [left, watch],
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
    choose('All levels welcome');
    fill('#duration_minutes', '90');
    choose('No');
  }

  /** Lets new fields get their values, which would otherwise replace what is typed. */
  async function chooseAndWait(label: string): Promise<void> {
    choose(label);
    await fixture.whenStable();
  }

  const sent = () => api.createEvent.calls.mostRecent().args[0].padel!;
  const sentPrices = () => api.createEvent.calls.mostRecent().args[0].sign_up_options.map(option => option.price_per_player);
  function expectRefused(error: string, context = ''): void {
    submit();
    expect(errorText()).withContext(context).toBe(error);
    expect(api.createEvent).not.toHaveBeenCalled();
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
      expect(field('#duration_minutes').value).toBe('');
      expect(el().querySelectorAll('input[type=radio]').length).toBe(4);
      expect(el().querySelectorAll('input[type=radio]:checked').length).toBe(0);
      expect(el().querySelector('#level_min, #level_max, #court_venue, #court_name')).toBeNull();
      expect(field('.option-price').value).toBe('');
      expect(field<HTMLSelectElement>('#currency').selectedOptions[0].text).toBe('Euros (€)');
      expect(field('#price_hint').textContent).toBe('Leave a price empty only if players have nothing to pay. The page will say so.');
      expect(field('.option-price').getAttribute('aria-describedby')).toBe('price_hint');
      expect(el().querySelector('#distance_km, #pace_min_km, #avg_speed_kmh')).toBeNull();
      expect(Array.from(el().querySelectorAll('fieldset')).map(set => set.querySelector('legend')!.textContent))
        .toEqual(['Which levels are welcome?', 'Is a court booked?']);
    });

    it('says what an empty price means, depending on whether a court is booked', () => {
      const booked = ['Nothing to pay', 'Leave a price empty only if players have nothing to pay. The page will say so.'];
      const notBooked = ['Unknown price', "Leave a price empty if you don't know it yet. The page will say so."];
      const texts = () => [field('.option-price').placeholder, field('#price_hint').textContent!];
      expect(texts()).toEqual(booked);
      for (const [answer, expected] of [['No', notBooked], ['Yes', booked], ['No', notBooked]] as [string, string[]][]) {
        choose(answer);
        expect(texts()).withContext(answer).toEqual(expected);
        expect(field('.option-price').getAttribute('aria-describedby')).toBe('price_hint');
      }
    });

    it('asks for every detail in turn before sending', async () => {
      fillShared();
      expectRefused('Please say which levels are welcome.');
      await chooseAndWait('A range of levels');
      expect(['#level_min', '#level_max'].map(id => field(id).getAttribute('aria-describedby'))).toEqual(['level_hint', 'level_hint']);
      expect(field('#level_hint').textContent).toBe('Levels go from 1.0 to 7.0.');
      expectRefused('Please enter the lowest level.');
      fill('#level_min', '3.4');
      expectRefused('Please enter the highest level.');
      fill('#level_max', '3.9');
      expectRefused('Length must be a whole number of minutes between 30 and 480.');
      fill('#duration_minutes', '60');
      expectRefused('Please say whether a court is booked.');
      await chooseAndWait('Yes');
      expectRefused('Please say where the court is.');
      fill('#court_venue', '   ');
      expectRefused('Please say where the court is.');
      fill('#court_venue', ' Club Padel Sants ');
      submit();
      expect(errorText()).toBe('');
      expect(sent()).toEqual({
        all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 60,
        court_booked: true, court_venue: 'Club Padel Sants', court_name: '', currency: '',
      });
    });

    it('only accepts levels from 1.0 to 7.0 with one decimal, in order', async () => {
      fillRequired();
      await chooseAndWait('A range of levels');
      for (const [name, selector, other] of [['lowest', '#level_min', '#level_max'], ['highest', '#level_max', '#level_min']]) {
        fill(other, name === 'lowest' ? '7' : '1');
        for (const value of ['0.9', '7,1', '0', '-3', '34', 'abc', '1e0', '3.4 or so']) {
          fill(selector, value);
          expectRefused(`The ${name} level must be a number from 1.0 to 7.0.`, value);
        }
        for (const value of ['3.45', '3,45', '3.40']) {
          fill(selector, value);
          expectRefused(`The ${name} level can only have one decimal, such as 3.5.`, value);
        }
      }
      fill('#level_min', '4');
      fill('#level_max', '3.9');
      expectRefused("The lowest level can't be above the highest level.");
      for (const [min, max] of [['1', '7'], ['3.5', '3.5'], ['1.0', '1,1'], [' 3,4 ', '3.9']]) {
        component.loading = false;
        fill('#level_min', min);
        fill('#level_max', max);
        submit();
        expect([sent().level_min, sent().level_max]).toEqual([min, max].map(level => Number(level.replace(',', '.'))));
      }
    });

    it('sends nothing that was typed under an answer that no longer applies', async () => {
      fillRequired();
      await chooseAndWait('A range of levels');
      await chooseAndWait('Yes');
      fill('#level_min', '9');
      fill('#court_venue', 'Club');
      fill('#court_name', 'Court 3');
      choose('All levels welcome');
      choose('No');
      expect(el().querySelector('#level_min, #level_max, #court_venue, #court_name')).toBeNull();
      submit();
      expect(sent()).toEqual({ all_levels: true, level_min: null, level_max: null, duration_minutes: 90, court_booked: false, court_venue: '', court_name: '', currency: '' });
    });

    it('limits the court to 100 and 50 characters, counted as the API does', async () => {
      fillRequired();
      await chooseAndWait('Yes');
      expect([field('#court_venue').maxLength, field('#court_name').maxLength]).toEqual([100, 50]);
      component.padel.court_venue = 'a'.repeat(101);
      expectRefused('The answer to “Where?” must be 100 characters or fewer.');
      component.padel.court_venue = '🎾'.repeat(100);
      component.padel.court_name = 'a'.repeat(51);
      expectRefused('The answer to “Which court?” must be 50 characters or fewer.');
      component.padel.court_name = '🎾'.repeat(50);
      submit();
      expect(api.createEvent).toHaveBeenCalledTimes(1);
    });

    it('sends the price with its currency', () => {
      fillRequired();
      for (const [value, currency] of [['6.5', 'EUR'], ['6.50', 'EUR'], ['6,50', 'EUR'], [' 6 ', 'CHF'], ['0.01', 'GBP'], ['1000', 'MAD'], ['19,99', 'PLN']]) {
        component.loading = false;
        fill('.option-price', value);
        fill('#currency', currency, 'change');
        submit();
        expect([sentPrices(), sent().currency]).toEqual([[Number(value.replace(',', '.'))], currency]);
      }
    });

    it('sends a price and a maximum per option, and asks for the currency once', async () => {
      fillRequired();
      fill('.option-text', 'Join event');
      fill('.option-max', '4');
      field('.btn-add-option').click();
      fixture.detectChanges();
      await fixture.whenStable();
      fill('.option:last-child .option-text', 'Just to watch');
      expect(el().querySelectorAll('#currency').length).toBe(1);
      submit();
      expect([sentPrices(), sent().currency]).toEqual([[null, null], '']);
      component.loading = false;
      fill('.option:last-child .option-price', '2,50');
      submit();
      expect([sentPrices(), sent().currency]).toEqual([[null, 2.5], 'EUR']);
      component.loading = false;
      fill('.option:first-child .option-price', '5');
      fill('.option:last-child .option-price', '');
      submit();
      expect(api.createEvent.calls.mostRecent().args[0].sign_up_options).toEqual([
        { ...plainOption(), text: 'Join event', max_attendees: 4, price_per_player: 5 }, { ...plainOption(), text: 'Just to watch' },
      ]);
      expect(sent().currency).toBe('EUR');
    });

    it('refuses other prices', () => {
      fillRequired();
      fill('.option-price', '0');
      expectRefused('The price per player must be a number above 0, up to 1000, such as 6.50. You can also leave it empty.');
    });

    it('saves the event with its limit, and opens it', () => {
      fillRequired();
      fill('.option-max', '4');
      submit();
      const [event, sport] = api.createEvent.calls.mostRecent().args;
      expect([sport, event.sign_up_options]).toEqual(['padel', [{ ...plainOption(), max_attendees: 4 }]]);
      expect(event.padel).toEqual({ all_levels: true, level_min: null, level_max: null, duration_minutes: 90, court_booked: false, court_venue: '', court_name: '', currency: '' });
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
      const key = api.createEvent.calls.mostRecent().args[2];
      expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
      api.createEvent.and.returnValue(of({ event: { id: 9 } }));
      submit();
      expect(api.createEvent.calls.mostRecent().args[2]).toBe(key);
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
      api.getEvent.and.returnValue(of(saved()));
      api.updateEvent.and.returnValue(of(saved()));
      await open('7');
      expect(api.getEvent).toHaveBeenCalledOnceWith(7, 'padel');
      expect(['#level_min', '#level_max', '.option-price'].map(id => field(id).value.replace(',', '.'))).toEqual(['3.4', '4.0', '6.50']);
      expect(['#duration_minutes', '#court_venue', '#court_name', '#currency', '#start_time'].map(id => field(id).value))
        .toEqual(['90', 'Club Padel Sants', 'court 3', 'EUR', '09:30']);
      expect(Array.from(el().querySelectorAll('.answer:has(:checked)')).map(answer => answer.textContent!.trim())).toEqual(['A range of levels', 'Yes']);
      submit();
      const [id, event, sport] = api.updateEvent.calls.mostRecent().args;
      expect([id, event.sign_up_options, sport]).toEqual([7, [left, watch], 'padel']);
      expect([event.start_time, event.start_time_local]).toEqual(['2099-07-01T09:30:00+02:00', '']);
      expect(event.padel).toEqual(details);
      expect(metrics.eventEdited).toHaveBeenCalledOnceWith(7, 'padel');
      expect(router.navigate).toHaveBeenCalledOnceWith(['/padel', 7]);

      component.loading = false;
      fill('#start_time', '10:00');
      submit();
      expect(api.updateEvent.calls.mostRecent().args[1].start_time_local).toBe('2099-07-01T10:00');
    });

    for (const [name, price_per_player, currency, shown] of [
      ['keeps another currency', 60, 'SEK', 'SEK'], ['offers euros for an event without a price', null, '', 'EUR'],
    ] as const) {
      it(name, async () => {
        const padel = { ...details, currency };
        api.getEvent.and.returnValue(of(saved({ padel, sign_up_options: [{ ...left, price_per_player }] })));
        api.updateEvent.and.returnValue(of(saved()));
        await open('7');
        expect(field('#currency').value).toBe(shown);
        submit();
        expect(api.updateEvent.calls.mostRecent().args[1].padel).toEqual(padel);
      });
    }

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
      const [id, event, sport] = api.updateEventAsAdmin.calls.mostRecent().args;
      expect([id, event.start_time, event.start_time_local, event.sign_up_options, sport]).toEqual([7, '2020-07-01T09:30:00+02:00', '', [left, watch], 'padel']);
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
