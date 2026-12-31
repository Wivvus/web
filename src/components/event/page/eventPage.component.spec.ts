import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { environment } from '../../../environments/environment.development';
import { EVENT_NOUNS, Event, PadelDetails, SPORTS, SignUpOption, Sport, plainOption } from '../../../models/event.model';
import { formatEventDate } from '../../../utils/event-time';
import { useSites } from '../../../utils/sites.testing';
import { EventPageComponent } from './eventPage.component';

const option = (id: number, text: string, changes: Partial<SignUpOption> = {}): SignUpOption => ({ ...plainOption(), id, text, ...changes });

const ATTENDEES = { run: 'runner', ride: 'rider', padel: 'player' };

describe('EventPageComponent', () => {
  useSites();

  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let userId: number | null;
  let fixture: ComponentFixture<EventPageComponent>;

  const future = '2099-07-01T09:30:00+02:00';
  const past = '2020-07-01T09:30:00+02:00';
  const text = () => fixture.nativeElement.textContent;
  const button = (selector: string): HTMLButtonElement => fixture.nativeElement.querySelector(selector);

  function open(sport: Sport, overrides: Partial<Event> = {}, query: Record<string, string> = {}): void {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    fixture = TestBed.createComponent(EventPageComponent);
    fixture.componentInstance.sport = sport;
    fixture.componentInstance.event = {
      ...new Event(), id: 7, sport, name: 'Sunday outing', creator_id: 1, creator_name: 'Ana',
      start_time: future, timezone: 'Europe/Madrid', location: { lat: 40.4, long: -3.7 }, ...overrides,
    };
    fixture.detectChanges();
  }

  function attending(isAttending: boolean): void {
    api.getAttendees.and.returnValue(of({
      attendees: isAttending ? [{ name: 'Ben', avatar_url: '' }] : [], is_attending: isAttending, my_option_id: null, sign_up_options: [plainOption()],
    }));
  }

  beforeEach(() => {
    userId = 2;
    api = jasmine.createSpyObj('ApiService', ['getRatings', 'getAttendees', 'attend', 'dropAttendance', 'deleteEvent']);
    api.getRatings.and.returnValue(of({ ratings: [], average: null }));
    api.attend.and.returnValue(of({}));
    api.dropAttendance.and.returnValue(of({}));
    api.deleteEvent.and.returnValue(of({}));
    attending(false);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventDropped', 'eventDeleted']);
    TestBed.configureTestingModule({
      imports: [EventPageComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: SeoService, useValue: jasmine.createSpyObj('SeoService', ['setEvent', 'removeStructuredData']) },
        { provide: AuthService, useValue: { getUser: () => userId && { db_id: userId }, isAuthenticated: () => !!userId } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  for (const sport of SPORTS) {
    describe(`for a ${sport}`, () => {
      const noun = EVENT_NOUNS[sport];
      const other = {
        run: /\b(rid(e|er|ers)|padel|players?)\b/i, ride: /\b(run(ner|ners)?|padel|players?)\b/i, padel: /\b(rid(e|er|ers)|run(ner|ners)?|padel(?! event))\b/i,
      }[sport];

      it('joins and drops out', () => {
        jasmine.clock().install();
        open(sport);
        expect(metrics.eventViewed).toHaveBeenCalledWith(7, 'Sunday outing', sport);
        expect(api.getRatings).toHaveBeenCalledWith(7, sport);
        expect(button('.btn-attend').textContent).toBe(`Join this ${noun}`);
        attending(true);
        button('.btn-attend').click();
        fixture.detectChanges();
        expect(api.attend).toHaveBeenCalledOnceWith(7, null, sport);
        expect(api.getAttendees).toHaveBeenCalledWith(7, sport);
        expect(text()).toContain(`1 ${ATTENDEES[sport]} attending`);

        jasmine.clock().tick(500);
        button('.btn-drop').click();
        jasmine.clock().uninstall();
        expect(api.dropAttendance).toHaveBeenCalledOnceWith(7, sport);
        expect(metrics.eventDropped).toHaveBeenCalledOnceWith(7, sport);
        expect(text()).not.toMatch(other);
      });

      it('links to its own page when sharing and in calendars', () => {
        open(sport);
        const page = fixture.componentInstance;
        expect(page.shareUrl).toBe(sport === 'run' ? 'https://run.wivvus.com/7' : `https://wivvus.com/${sport}/7`);
        const invitation = { run: 'Run with us', ride: 'Ride with us', padel: 'Play padel with us' }[sport];
        expect(page.shareText).toBe(`${invitation} at Sunday outing on ${formatEventDate(page.event)}, more info here: ${page.shareUrl}`);
        expect(new URL(page.googleCalendarUrl!).searchParams.get('details')).toBe(`https://wivvus.com/${sport}/7`);
      });

      if (sport !== 'padel') it("shares the address on the sport's site when it is on", () => {
        environment.sportSites[sport].enabled = true;
        open(sport);
        expect(fixture.componentInstance.shareUrl).toBe(`https://${sport === 'run' ? 'run' : 'cycle'}.wivvus.com/7`);
        expect(new URL(fixture.componentInstance.googleCalendarUrl!).searchParams.get('details')).toBe(`https://wivvus.com/${sport}/7`);
      });

      it('escapes the name in the calendar file', async () => {
        open(sport, { name: 'Hills, coffee; cake \\o/\r\nATTENDEE:x' });
        const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
        spyOn(HTMLAnchorElement.prototype, 'click');
        fixture.componentInstance.downloadIcs();
        const lines = (await (createUrl.calls.mostRecent().args[0] as Blob).text()).split('\r\n');
        expect(lines).toContain('SUMMARY:wivvus.com - Hills\\, coffee\\; cake \\\\o/\\nATTENDEE:x');
        expect(lines).toContain(`DESCRIPTION:https://wivvus.com/${sport}/7`);
        expect(lines.some(line => line.startsWith('ATTENDEE'))).toBeFalse();
      });

      it('returns after logging in to join', () => {
        userId = null;
        open(sport);
        button('.btn-attend').click();
        expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], {
          queryParams: { returnUrl: `/${sport}/7?attend=true`, message: `You need to log in to join this ${noun}` }
        });
        expect(api.getAttendees).not.toHaveBeenCalled();
      });

      it('returns with the picked option after logging in', () => {
        userId = null;
        open(sport, { sign_up_options: [option(21, '5 km'), option(22, '10 km')] });
        button('li:nth-child(2) .btn-option').click();
        expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], {
          queryParams: { returnUrl: `/${sport}/7?attend=true&option=22`, message: `You need to log in to join this ${noun}` }
        });
      });

      it('joins automatically once when asked to', async () => {
        router.navigate.and.resolveTo(true);
        open(sport, {}, { attend: 'true' });
        await fixture.whenStable();
        expect(api.attend).toHaveBeenCalledOnceWith(7, null, sport);
      });

      it('lets its creator edit and delete it', () => {
        userId = 1;
        open(sport);
        button('.btn-edit').click();
        expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, 7, 'edit']);
        spyOn(window, 'confirm').and.returnValue(true);
        button('.btn-delete').click();
        expect(api.deleteEvent).toHaveBeenCalledOnceWith(7, sport);
        expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(7, sport);
        expect(router.navigate).toHaveBeenCalledWith(['/']);
        expect(text()).not.toMatch(other);
      });

      it('offers attendees a review once it has taken place', () => {
        attending(true);
        open(sport, { start_time: past });
        fixture.detectChanges();
        expect(text()).toContain(`This ${noun} has already taken place.`);
        expect(button('.btn-drop').disabled).toBeTrue();
        button('.btn-rate').click();
        expect(router.navigate).toHaveBeenCalledOnceWith([`/${sport}`, 7, 'review']);
        expect(text()).not.toMatch(other);
      });
    });
  }

  describe('in calendars', () => {
    const padel = (duration_minutes: number): PadelDetails =>
      ({ all_levels: true, level_min: null, level_max: null, duration_minutes, court_booked: false, court_venue: '', court_name: '', currency: '' });
    for (const [name, sport, start_time, details, dates] of [
      ['a run lasts an hour', 'run', future, undefined, '20990701T073000Z/20990701T083000Z'],
      ['a ride lasts an hour', 'ride', future, undefined, '20990701T073000Z/20990701T083000Z'],
      ['a padel event lasts as long as it says', 'padel', future, padel(90), '20990701T073000Z/20990701T090000Z'],
      ['a padel event without details lasts an hour', 'padel', future, undefined, '20990701T073000Z/20990701T083000Z'],
      ['a padel event can end the next day', 'padel', '2098-12-31T23:30:00+01:00', padel(120), '20981231T223000Z/20990101T003000Z'],
      // In Madrid the clock goes from 01:59 to 03:00, and from 02:59 back to 02:00.
      ['a padel event can last through the start of summer time', 'padel', '2027-03-28T01:30:00+01:00', padel(90), '20270328T003000Z/20270328T020000Z'],
      ['a padel event can last through the end of summer time', 'padel', '2027-10-31T01:30:00+02:00', padel(90), '20271030T233000Z/20271031T010000Z'],
    ] as [string, Sport, string, PadelDetails | undefined, string][]) {
      it(name, async () => {
        open(sport, { start_time, padel: details });
        expect(new URL(fixture.componentInstance.googleCalendarUrl!).searchParams.get('dates')).toBe(dates);
        const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
        spyOn(HTMLAnchorElement.prototype, 'click');
        fixture.componentInstance.downloadIcs();
        const lines = (await (createUrl.calls.mostRecent().args[0] as Blob).text()).split('\r\n');
        const [start, end] = dates.split('/');
        expect(lines).toContain(`DTSTART:${start}`);
        expect(lines).toContain(`DTEND:${end}`);
      });
    }
  });
});

for (const sport of SPORTS as readonly Sport[]) {
  describe(`EventPageComponent when an action fails on a ${sport}`, () => {
    let fixture: ComponentFixture<EventPageComponent>;
    let http: HttpTestingController;
    let router: jasmine.SpyObj<Router>;
    let metrics: jasmine.SpyObj<MetricsService>;
    let el: HTMLElement;

    const attendee = ATTENDEES[sport];
    const noun = EVENT_NOUNS[sport];
    const tryAgain = 'Sorry, something went wrong while updating your attendance. Please try again.';
    const notRefreshed = `Your attendance was updated, but we couldn't refresh the list of ${attendee}s.`;
    const options = [option(1, '5 km'), option(2, '10 km')];

    let loggedIn: boolean;
    beforeEach(() => loggedIn = true);

    const open = (changes: Partial<Event> = {}, query = {}): void => {
      router = jasmine.createSpyObj('Router', ['navigate'], { url: `/${sport}/7` });
      metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventDropped', 'eventDeleted']);
      TestBed.configureTestingModule({
        imports: [EventPageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          // Leaves out the map, which would load tiles.
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
          // Links need the real router.
          loggedIn ? { provide: Router, useValue: router } : provideRouter([]),
          { provide: MetricsService, useValue: metrics },
          { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: loggedIn, getUser: loggedIn ? { db_id: 3 } : null }) },
        ],
      });
      fixture = TestBed.createComponent(EventPageComponent);
      http = TestBed.inject(HttpTestingController);
      el = fixture.nativeElement;
      fixture.componentInstance.sport = sport;
      fixture.componentInstance.event = {
        ...new Event(7, 'Morning outing'), sport, creator_id: 3, creator_name: 'Zoe', start_time: '2999-01-09T09:30:00Z', ...changes,
      };
      // The page changes the counts.
      fixture.componentInstance.event.sign_up_options = structuredClone(fixture.componentInstance.event.sign_up_options);
      fixture.detectChanges();
      http.expectOne(req => req.url.endsWith(`/${sport}/7/ratings`)).flush({ ratings: [], average: null });
      fixture.detectChanges();
    };

    beforeEach(() => jasmine.clock().install());
    afterEach(() => {
      jasmine.clock().uninstall();
      http.verify();
      fixture.destroy();
    });

    const request = (method: string, path: string) => http.expectOne(req => req.method === method && req.url.endsWith(path));
    const attendRequest = () => request('POST', `/${sport}/7/attend`);
    const dropRequest = () => request('DELETE', `/${sport}/7/attend`);
    const deleteRequest = () => request('DELETE', `/${sport}/7`);
    const attendanceRequest = () => request('GET', `/${sport}/7/attendees`);

    const fail = (req: ReturnType<typeof request>, status: number): void => {
      if (status === 0) {
        req.error(new ProgressEvent('error'));
      } else {
        req.flush({}, { status, statusText: 'Error' });
      }
      fixture.detectChanges();
    };
    const succeed = (req: ReturnType<typeof request>): void => {
      req.flush({ success: true });
      fixture.detectChanges();
    };
    const afterDoubleClick = (): void => {
      jasmine.clock().tick(500);
      fixture.detectChanges();
    };
    /** With the options that the page has already, unless they changed. */
    const loadAttendance = (attending: boolean, optionId: number | null = null, sign_up_options = fixture.componentInstance.options): void => {
      attendanceRequest().flush({
        attendees: attending ? [{ name: 'Zoe', avatar_url: '' }] : [],
        is_attending: attending,
        my_option_id: optionId,
        sign_up_options,
      });
      fixture.detectChanges();
    };

    const click = (selector: string): void => {
      el.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    const alerts = () => Array.from(el.querySelectorAll('[role="alert"]'), alert => alert.textContent);
    const attendAlert = () => el.querySelector('.attend-section [role="alert"]')?.textContent;
    const heading = () => el.querySelector('.attendees-title')!.textContent!.trim();
    const selectedOption = () => el.querySelector('.btn-option-selected')?.textContent;

    it('says that attending failed until it works', () => {
      open();
      loadAttendance(false);
      click('.btn-attend');
      fail(attendRequest(), 500);
      loadAttendance(false);
      expect(attendAlert()).toBe(tryAgain);

      click('.btn-attend');
      expect(alerts()).toEqual([]);
      succeed(attendRequest());
      loadAttendance(true);
      expect(alerts()).toEqual([]);
      expect(el.querySelector('.btn-drop')).not.toBeNull();
      expect(heading()).toBe(`1 ${attendee} attending`);
    });

    it('says that dropping out failed until it works', () => {
      open();
      loadAttendance(true);
      click('.btn-drop');
      fail(dropRequest(), 500);
      loadAttendance(true);
      expect(attendAlert()).toBe(tryAgain);
      expect(metrics.eventDropped).not.toHaveBeenCalled();

      click('.btn-drop');
      expect(alerts()).toEqual([]);
      succeed(dropRequest());
      loadAttendance(false);
      expect(alerts()).toEqual([]);
      expect(el.querySelector('.btn-attend')).not.toBeNull();
      expect(metrics.eventDropped).toHaveBeenCalledOnceWith(7, sport);
    });

    it('shows no error when attending worked but its response was lost', () => {
      open();
      loadAttendance(false);
      click('.btn-attend');
      fail(attendRequest(), 0);
      loadAttendance(true);
      expect(alerts()).toEqual([]);
      expect(el.querySelector('.btn-drop')).not.toBeNull();
    });

    it('shows no error when dropping out worked but its response was lost', () => {
      open();
      loadAttendance(true);
      click('.btn-drop');
      fail(dropRequest(), 0);
      loadAttendance(false);
      expect(alerts()).toEqual([]);
      expect(el.querySelector('.btn-attend')).not.toBeNull();
    });

    it('says that changing the option failed, unless it did change', () => {
      open({ sign_up_options: options });
      loadAttendance(true, 1);
      click('li:nth-child(2) .btn-option');
      fail(attendRequest(), 0);
      loadAttendance(true, 1);
      expect(attendAlert()).toBe(tryAgain);
      expect(selectedOption()).toBe('5 km');

      click('li:nth-child(2) .btn-option');
      fail(attendRequest(), 0);
      loadAttendance(true, 2);
      expect(alerts()).toEqual([]);
      expect(selectedOption()).toBe('10 km');
    });

    for (const [status, message] of [
      [401, 'Your session has expired. Please log in again.'],
      [403, `This ${noun} has already taken place.`],
      [404, `This ${noun} no longer exists.`],
      [0, tryAgain],
    ] as const) {
      it(`explains a ${status} when the attendance can't be loaded either`, () => {
        open();
        loadAttendance(false);
        click('.btn-attend');
        fail(attendRequest(), status);
        fail(attendanceRequest(), status);
        expect(attendAlert()).toBe(message);
        expect(el.querySelector<HTMLButtonElement>('.btn-attend')!.disabled).toBeFalse();
      });
    }

    it('shows the right buttons when attending works but the reload fails', () => {
      open({ sign_up_options: options });
      loadAttendance(false);
      click('li:nth-child(2) .btn-option');
      succeed(attendRequest());
      fail(attendanceRequest(), 500);
      expect(attendAlert()).toBe(notRefreshed);
      expect(selectedOption()).toBe('10 km');
      expect(el.querySelector('.btn-drop')).not.toBeNull();
    });

    it('shows the right button when dropping out works but the reload fails', () => {
      open();
      loadAttendance(true);
      click('.btn-drop');
      succeed(dropRequest());
      fail(attendanceRequest(), 500);
      expect(attendAlert()).toBe(notRefreshed);
      expect(el.querySelector('.btn-attend')).not.toBeNull();
    });

    it('sends one request at a time', () => {
      open();
      loadAttendance(false);
      click('.btn-attend');
      click('.btn-attend');
      succeed(attendRequest());
      loadAttendance(true);
      // The second click of a double click can land on the button that appears.
      expect(busy('.btn-drop')).toBeTrue();
      click('.btn-drop');
      afterDoubleClick();
      expect(busy('.btn-drop')).toBeFalse();
    });

    const busy = (selector: string) => el.querySelector(selector)!.getAttribute('aria-disabled') === 'true';

    it('shows that the options are unavailable until the change is saved', () => {
      open({ sign_up_options: options });
      loadAttendance(false);
      click('li:nth-child(1) .btn-option');
      expect(busy('li:nth-child(1) .btn-option')).toBeTrue();
      expect(busy('li:nth-child(2) .btn-option')).toBeTrue();
      click('li:nth-child(2) .btn-option');

      succeed(attendRequest());
      afterDoubleClick();
      expect(busy('li:nth-child(2) .btn-option')).toBeFalse();
      const firstReload = attendanceRequest();
      click('li:nth-child(2) .btn-option');
      expect(firstReload.cancelled).toBeTrue();
      const second = attendRequest();
      expect(second.request.body).toEqual({ option_id: 2 });
      succeed(second);
      loadAttendance(true, 2);
      expect(selectedOption()).toBe('10 km');
      expect(alerts()).toEqual([]);
    });

    it('allows dropping out while the reload hangs', () => {
      open();
      loadAttendance(false);
      click('.btn-attend');
      expect(busy('.btn-attend')).toBeTrue();
      succeed(attendRequest());
      const hanging = attendanceRequest();
      afterDoubleClick();
      expect(busy('.btn-drop')).toBeFalse();
      click('.btn-drop');
      expect(busy('.btn-drop')).toBeTrue();
      expect(hanging.cancelled).toBeTrue();
      succeed(dropRequest());
      loadAttendance(false);
      expect(el.querySelector('.btn-attend')).not.toBeNull();
    });

    for (const query of [{}, { attend: 'true' }]) {
      it(`ignores a first load that is slower than the user's changes, with ${JSON.stringify(query)}`, () => {
        open({}, query);
        const firstLoad = attendanceRequest();
        click('.btn-attend');
        expect(firstLoad.cancelled).toBeTrue();
        succeed(attendRequest());
        loadAttendance(true);
        expect(heading()).toBe(`1 ${attendee} attending`);
        afterDoubleClick();
        click('.btn-drop');
        succeed(dropRequest());
        loadAttendance(false);
        expect(alerts()).toEqual([]);
        expect(el.querySelector('.btn-attend')).not.toBeNull();
      });
    }

    it('says that attending after login failed', () => {
      open({}, { attend: 'true' });
      loadAttendance(false);
      fail(attendRequest(), 500);
      loadAttendance(false);
      expect(attendAlert()).toBe(tryAgain);
    });

    it("says that attending after login failed when the attendance can't be loaded", () => {
      open({}, { attend: 'true' });
      fail(attendanceRequest(), 500);
      expect(attendAlert()).toBe(tryAgain);
    });

    describe('with one way to join and a limit', () => {
      const full = `Sorry, this ${noun} is full, so you can't join it.`;
      const places = () => el.querySelector('.places')?.textContent?.replace(/\s+/g, ' ').trim();
      const fullPlaces = 'Full 2 of 2 places taken. Nobody else can join unless a place becomes free.';
      const limited = (attendee_count: number, max_attendees: number | null = 2): Partial<Event> =>
        ({ attendee_count, sign_up_options: [{ ...plainOption(), attendee_count, max_attendees }] });
      const loginLink = () => el.querySelector<HTMLAnchorElement>('a.places-login');
      const loadPlaces = (count: number, max: number | null, is_attending = false): void => {
        attendanceRequest().flush({
          attendees: Array(count).fill({ name: 'Zoe', avatar_url: '' }), is_attending, my_option_id: null, ...limited(count, max),
        });
        fixture.detectChanges();
      };
      const expectBlocked = (blocked: boolean): void => {
        const button = el.querySelector<HTMLButtonElement>('.btn-attend')!;
        expect(button.disabled).toBe(blocked);
        expect(button.getAttribute('aria-describedby')).toBe(blocked ? 'places' : null);
      };

      it('says how many places are taken, and shows no options', () => {
        open(limited(3, 8));
        loadPlaces(3, 8);
        expect(places()).toBe('3 of 8 places taken');
        expectBlocked(false);
        expect(el.querySelector('.attend-options, .attendee-group')).toBeNull();
      });

      it('says nothing without one', () => {
        open(limited(3, null));
        loadPlaces(3, null);
        expect(places()).toBeUndefined();
        expectBlocked(false);
      });

      it('keeps others from joining when full', () => {
        open(limited(2));
        loadPlaces(2, 2);
        expect(places()).toBe(fullPlaces);
        expectBlocked(true);
      });

      it("keeps people who aren't logged in from joining when full, but lets those who joined log in to drop out", () => {
        loggedIn = false;
        open(limited(2));
        expect(places()).toBe(fullPlaces);
        expectBlocked(true);
        expect(loginLink()!.textContent).toBe('Already joined? Log in to drop out');
        const url = new URL(loginLink()!.href);
        expect(url.pathname).toBe('/login');
        // Without attend=true, which would try to join.
        expect(url.searchParams.get('returnUrl')).toBe(`/${sport}/7`);
        expect(url.searchParams.get('message')).toBe('You need to log in to drop out');
      });

      it('only offers that login for a full event that is still to come', () => {
        loggedIn = false;
        for (const changes of [{}, limited(2, 8), { ...limited(2), start_time: '2020-01-09T09:30:00Z' }]) {
          open(changes);
          expect(loginLink()).withContext(JSON.stringify(changes)).toBeNull();
          TestBed.resetTestingModule();
        }
        open(limited(2));
        expect(loginLink()).not.toBeNull();
      });

      it("doesn't offer it to people who are logged in, who can drop out at once after returning", () => {
        open(limited(2));
        loadPlaces(2, 2, true);
        expect(loginLink()).toBeNull();
        expect(alerts()).toEqual([]);
        click('.btn-drop');
        succeed(dropRequest());
        loadPlaces(1, 2);
        expect(places()).toBe('1 of 2 places taken');
      });

      it('lets someone who dropped out join again, also if the reload fails', () => {
        open(limited(2));
        loadPlaces(2, 2, true);
        click('.btn-drop');
        succeed(dropRequest());
        fail(attendanceRequest(), 500);
        expect(places()).toBe('1 of 2 places taken');
        expectBlocked(false);
      });

      it('lets the API decide while the attendance is unknown', () => {
        open(limited(2));
        fail(attendanceRequest(), 500);
        expectBlocked(false);
      });

      it('reads well when the limit was lowered', () => {
        open(limited(5));
        loadPlaces(5, 2);
        expect(places()).toBe('Full 5 people have joined, and the limit is now 2. Nobody else can join unless a place becomes free.');
      });

      it('is not full once it has taken place', () => {
        open({ ...limited(2), start_time: '2020-01-09T09:30:00Z' });
        loadPlaces(2, 2);
        expect(places()).toBe('2 of 2 places taken');
      });

      it('says that it is full when someone else took the last place, also with a changed limit', () => {
        open(limited(1, 8));
        loadPlaces(1, 8);
        click('.btn-attend');
        fail(attendRequest(), 409);
        loadPlaces(2, 2);
        expect(attendAlert()).toBe(full);
        expect(places()).toBe(fullPlaces);
        expectBlocked(true);
      });

      it('says that it is full after logging in, without trying to join', () => {
        open(limited(2), { attend: 'true' });
        loadPlaces(2, 2);
        expect(attendAlert()).toBe(full);
      });

      it('says which option is full if the event got options meanwhile', () => {
        open();
        loadAttendance(false);
        click('.btn-attend');
        fail(attendRequest(), 409);
        loadAttendance(false, null, [option(1, '5 km', { max_attendees: 2, attendee_count: 2 }), option(2, '10 km')]);
        expect(attendAlert()).toBe('Sorry, “5 km” is full. You can still choose another option.');
      });

      it('shows no error when joining worked, its response was lost and the event got options meanwhile', () => {
        open();
        loadAttendance(false);
        click('.btn-attend');
        fail(attendRequest(), 0);
        loadAttendance(true, 1, options);
        expect(alerts()).toEqual([]);
        expect(selectedOption()).toBe('5 km');
      });
    });

    describe('with a limit per option', () => {
      const eventFull = `Sorry, this ${noun} is full, so you can't join it.`;
      /** "Join event" with 4 places and "Just to watch", also with 4 or without a limit. */
      const choices = (joined: number, watching: number, watchMax: number | null = null): SignUpOption[] => [
        option(1, 'Join event', { max_attendees: 4, attendee_count: joined }), option(2, 'Just to watch', { max_attendees: watchMax, attendee_count: watching }),
      ];
      const buttons = () => Array.from(el.querySelectorAll<HTMLButtonElement>('.btn-option'));
      const disabled = () => buttons().map(button => button.disabled);
      const details = () => Array.from(el.querySelectorAll('.attend-options li'), li => li.querySelector('.option-details')?.textContent?.replace(/\s+/g, ' ').trim());

      it('shows the places of each option that has one, also to screen readers', () => {
        open({ sign_up_options: choices(3, 7) });
        loadAttendance(false);
        expect(details()).toEqual(['3 of 4 places taken', undefined]);
        expect(disabled()).toEqual([false, false]);
        expect(el.querySelector(`#${buttons()[0].getAttribute('aria-describedby')}`)!.textContent).toContain('3 of 4 places taken');
        expect(buttons()[1].getAttribute('aria-describedby')).toBeNull();
      });

      for (const as of ['logged in', 'a guest']) {
        it(`only blocks the options that are full for someone who is ${as}`, () => {
          loggedIn = as === 'logged in';
          open({ sign_up_options: choices(4, 7) });
          if (loggedIn) loadAttendance(false);
          expect(details()).toEqual(['Full 4 of 4 places taken', undefined]);
          expect(disabled()).toEqual([true, false]);
          const link = el.querySelector<HTMLAnchorElement>('a.places-login');
          expect(link?.textContent).toBe(loggedIn ? undefined : 'Already joined? Log in to change your option or drop out');
        });
      }

      it('lets someone with a full option switch and leave', () => {
        open({ sign_up_options: choices(4, 0) });
        loadAttendance(true, 1);
        expect(disabled()).toEqual([false, false]);
        expect(buttons().map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
        click('li:nth-child(2) .btn-option');
        const switching = attendRequest();
        expect(switching.request.body).toEqual({ option_id: 2 });
        succeed(switching);
        // Right at once, before the reload.
        expect(details()[0]).toBe('3 of 4 places taken');
        loadAttendance(true, 2, choices(3, 1));
        expect(selectedOption()).toBe('Just to watch');
        afterDoubleClick();
        click('.btn-drop');
        succeed(dropRequest());
        loadAttendance(false, null, choices(3, 0));
        expect(disabled()).toEqual([false, false]);
      });

      it('keeps full options blocked while the attendance reloads after a change', () => {
        open({ sign_up_options: [...choices(4, 0), option(3, 'Bring the balls')] });
        loadAttendance(false);
        click('li:nth-child(2) .btn-option');
        succeed(attendRequest());
        expect(disabled()).toEqual([true, false, false]);
        loadAttendance(true, 2);
      });

      it('keeps the focus on the chosen option when the counts are reloaded', () => {
        open({ sign_up_options: choices(1, 0) });
        document.body.appendChild(el);
        loadAttendance(false);
        buttons()[1].focus();
        click('li:nth-child(2) .btn-option');
        succeed(attendRequest());
        loadAttendance(true, 2, choices(1, 1));
        expect(document.activeElement).toBe(buttons()[1]);
      });

      it('lets the organiser switch', () => {
        // The organiser is who is logged in here.
        open({ sign_up_options: choices(1, 0) });
        loadAttendance(true, 1);
        expect(el.querySelector('.btn-edit')).not.toBeNull();
        click('li:nth-child(2) .btn-option');
        succeed(attendRequest());
        loadAttendance(true, 2, choices(0, 1));
        expect(selectedOption()).toBe('Just to watch');
        expect(details()[0]).toBe('0 of 4 places taken');
      });

      it('says which option filled up meanwhile, and that others are open', () => {
        open({ sign_up_options: choices(3, 0) });
        loadAttendance(false);
        click('li:nth-child(1) .btn-option');
        fail(attendRequest(), 409);
        loadAttendance(false, null, choices(4, 0));
        expect(attendAlert()).toBe('Sorry, “Join event” is full. You can still choose another option.');
        expect(details()[0]).toBe('Full 4 of 4 places taken');
        expect(disabled()).toEqual([true, false]);
      });

      it('says that someone keeps their option if the other one filled up meanwhile', () => {
        open({ sign_up_options: choices(3, 1) });
        loadAttendance(true, 2);
        click('li:nth-child(1) .btn-option');
        fail(attendRequest(), 409);
        loadAttendance(true, 2, choices(4, 1));
        expect(attendAlert()).toBe('Sorry, “Join event” is full, so you still have “Just to watch”.');
        expect(selectedOption()).toBe('Just to watch');
      });

      it('says that the whole event is full if no option is left', () => {
        open({ sign_up_options: choices(4, 3, 4) });
        loadAttendance(false);
        click('li:nth-child(2) .btn-option');
        fail(attendRequest(), 409);
        loadAttendance(false, null, choices(4, 4, 4));
        expect(attendAlert()).toBe(eventFull);
        expect(disabled()).toEqual([true, true]);
      });

      it('says that an option is gone, and shows the ones that there are now', () => {
        open({ sign_up_options: choices(1, 0) });
        loadAttendance(false);
        click('li:nth-child(2) .btn-option');
        fail(attendRequest(), 400);
        loadAttendance(false, null, [choices(1, 0)[0], option(3, 'Bring the balls')]);
        expect(attendAlert()).toBe('The option you picked is no longer available. Please choose again.');
        expect(buttons().map(button => button.textContent)).toEqual(['Join event', 'Bring the balls']);
      });

      it('says so if only one way to join is left, or everything is full', () => {
        open({ sign_up_options: choices(1, 0) });
        loadAttendance(false);
        click('li:nth-child(2) .btn-option');
        fail(attendRequest(), 400);
        loadAttendance(false, null, [plainOption()]);
        expect(attendAlert()).toBe(`The option you picked is no longer available. You can still join this ${noun}.`);
        click('.btn-attend');
        fail(attendRequest(), 400);
        loadAttendance(false, null, choices(4, 4, 4));
        expect(attendAlert()).toBe(`The option you picked is no longer available, and this ${noun} is full.`);
      });

      describe('after logging in to join', () => {
        it('says that the picked option is full, without trying to join', () => {
          open({ sign_up_options: choices(3, 0) }, { attend: 'true', option: '1' });
          loadAttendance(false, null, choices(4, 0));
          expect(attendAlert()).toBe('Sorry, “Join event” is full. You can still choose another option.');
          expect(details()[0]).toBe('Full 4 of 4 places taken');
        });

        it('says that it is full when the last place goes meanwhile, and reloads the counts', () => {
          open({ sign_up_options: choices(3, 0) }, { attend: 'true', option: '1' });
          loadAttendance(false);
          fail(attendRequest(), 409);
          loadAttendance(false, null, choices(4, 0));
          expect(attendAlert()).toBe('Sorry, “Join event” is full. You can still choose another option.');
          expect(details()[0]).toBe('Full 4 of 4 places taken');
        });

        for (const [query, message] of [
          [{ option: '2' }, eventFull], [{}, eventFull], [{ option: '9' }, `The option you picked is no longer available, and this ${noun} is full.`],
        ] as const) {
          it(`says that everything is full, with ${JSON.stringify(query)}`, () => {
            open({ sign_up_options: choices(4, 4, 4) }, { attend: 'true', ...query });
            loadAttendance(false);
            expect(attendAlert()).toBe(message);
          });
        }

        it('sends nothing for someone who has the full option already, and switches to another', () => {
          open({ sign_up_options: choices(4, 0) }, { attend: 'true', option: '1' });
          loadAttendance(true, 1);
          expect(alerts()).toEqual([]);
          TestBed.resetTestingModule();
          open({ sign_up_options: choices(4, 0) }, { attend: 'true', option: '2' });
          loadAttendance(true, 1);
          succeed(attendRequest());
          loadAttendance(true, 2, choices(3, 1));
          expect(alerts()).toEqual([]);
        });
      });
    });

    describe('after logging in to join', () => {
      const gone = 'The option you picked is no longer available. Please choose again.';
      const past = { start_time: '2020-01-09T09:30:00Z' };

      it('joins with the picked option', () => {
        open({ sign_up_options: options }, { attend: 'true', option: '2' });
        loadAttendance(false);
        const joining = attendRequest();
        expect(joining.request.body).toEqual({ option_id: 2 });
        succeed(joining);
        attendanceRequest().flush({ attendees: [{ name: 'Zoe', avatar_url: '', option_text: '10 km' }], is_attending: true, my_option_id: 2, sign_up_options: options });
        fixture.detectChanges();
        expect(selectedOption()).toBe('10 km');
        expect(Array.from(el.querySelectorAll('.attendee-group-count'), count => count.textContent)).toEqual(['0', '1']);
        expect(alerts()).toEqual([]);
      });

      for (const option of ['9', '', '2abc', '02', '2.0', '-1', 'null']) {
        it(`lets people choose again if the option is "${option}"`, () => {
          open({ sign_up_options: options }, { attend: 'true', option });
          loadAttendance(false);
          expect(attendAlert()).toBe(gone);
          expect(selectedOption()).toBeUndefined();

          click('li:nth-child(1) .btn-option');
          expect(alerts()).toEqual([]);
          const joining = attendRequest();
          expect(joining.request.body).toEqual({ option_id: 1 });
          succeed(joining);
          loadAttendance(true, 1);
          expect(selectedOption()).toBe('5 km');
        });
      }

      it('lets people choose if the event has options since', () => {
        open({ sign_up_options: options }, { attend: 'true' });
        loadAttendance(false);
        expect(attendAlert()).toBe(`This ${noun} now has options. Please choose one to join.`);
      });

      it('lets people join if the event has no options any more', () => {
        open({}, { attend: 'true', option: '2' });
        loadAttendance(false);
        expect(attendAlert()).toBe(`The option you picked is no longer available. You can still join this ${noun}.`);
        click('.btn-attend');
        expect(alerts()).toEqual([]);
        const joining = attendRequest();
        expect(joining.request.body).toEqual({});
        succeed(joining);
        loadAttendance(true);
      });

      for (const current of [1, null]) {
        it(`changes the option of someone who is attending with ${current}`, () => {
          open({ sign_up_options: options }, { attend: 'true', option: '2' });
          loadAttendance(true, current);
          const changing = attendRequest();
          expect(changing.request.body).toEqual({ option_id: 2 });
          succeed(changing);
          loadAttendance(true, 2);
          expect(selectedOption()).toBe('10 km');
        });
      }

      // The requests that are sent anyway would fail http.verify().
      for (const [name, changes, query, message] of [
        ['with the same option', { sign_up_options: options }, { option: '1' }, undefined],
        ['and picked no option', { sign_up_options: options }, {}, undefined],
        ['and picked an option that is gone', { sign_up_options: options }, { option: '9' }, gone],
        ['if the event has no options any more', {}, { option: '1' }, undefined],
      ] as const) {
        it(`sends nothing for someone who is attending ${name}`, () => {
          open({ ...changes } as Partial<Event>, { attend: 'true', ...query });
          loadAttendance(true, 1);
          expect(attendAlert()).toBe(message);
        });
      }

      it('ignores an option without a request to join', () => {
        open({ sign_up_options: options }, { option: '2' });
        loadAttendance(false);
        expect(alerts()).toEqual([]);
      });

      it('says that joining with the picked option failed', () => {
        open({ sign_up_options: options }, { attend: 'true', option: '2' });
        loadAttendance(false);
        fail(attendRequest(), 500);
        loadAttendance(false);
        expect(attendAlert()).toBe(tryAgain);
      });

      for (const query of [{}, { option: '9' }]) {
        it(`does not ask to choose once it has taken place, with ${JSON.stringify(query)}`, () => {
          open({ sign_up_options: options, ...past }, { attend: 'true', ...query });
          loadAttendance(false);
          expect(attendAlert()).toBe(`This ${noun} has already taken place.`);
        });
      }
    });

    it('says that deleting failed until it works', () => {
      spyOn(window, 'confirm').and.returnValue(true);
      open();
      loadAttendance(false);
      click('.btn-delete');
      fail(deleteRequest(), 500);
      expect(alerts()).toEqual([`Sorry, something went wrong while deleting this ${noun}. Please try again.`]);
      expect(attendAlert()).toBeUndefined();
      expect(metrics.eventDeleted).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();

      click('.btn-delete');
      expect(alerts()).toEqual([]);
      succeed(deleteRequest());
      expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(7, sport);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
    });
  });
}
