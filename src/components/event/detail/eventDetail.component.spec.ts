import { CUSTOM_ELEMENTS_SCHEMA, PLATFORM_ID } from '@angular/core';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventDetailComponent } from './eventDetail.component';
import { MapComponent } from '../../map/map.component';
import { Event } from '../../../models/event.model';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SSR_RESPONSE } from '../../../tokens/ssr.tokens';

describe('EventDetailComponent when the run fails to load', () => {
  let fixture: ComponentFixture<EventDetailComponent>;
  let router: jasmine.SpyObj<Router>;
  let response: { status: jasmine.Spy };

  function failToLoad(platform: 'server' | 'browser', status: number): void {
    router = jasmine.createSpyObj('Router', ['navigate'], { url: '/run/7' });
    response = { status: jasmine.createSpy('status') };
    const params = convertToParamMap({ id: '7' });
    TestBed.configureTestingModule({
      imports: [EventDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params, queryParamMap: convertToParamMap({}) } } },
        { provide: Router, useValue: router },
        { provide: SSR_RESPONSE, useValue: platform === 'server' ? response : null },
      ],
    });
    fixture = TestBed.createComponent(EventDetailComponent);
    fixture.detectChanges();
    const req = TestBed.inject(HttpTestingController).expectOne({ method: 'GET' });
    if (status === 0) {
      req.error(new ProgressEvent('error'));
    } else {
      req.flush({}, { status, statusText: 'Error' });
    }
    fixture.detectChanges();
  }

  const notFoundPage = () => (fixture.nativeElement as HTMLElement).querySelector('app-not-found');

  it('serves the not found page with a 404 when the run does not exist', () => {
    failToLoad('server', 404);
    expect(response.status).toHaveBeenCalledOnceWith(404);
    expect(notFoundPage()).not.toBeNull();
  });

  for (const [reason, status] of [['is failing', 500], ['is unreachable', 0]] as const) {
    it(`serves a 503 when the API ${reason}`, () => {
      failToLoad('server', status);
      expect(response.status).toHaveBeenCalledOnceWith(503);
      expect(notFoundPage()).toBeNull();
    });
  }

  it('goes to the home page in the browser', () => {
    failToLoad('browser', 404);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
    expect(notFoundPage()).toBeNull();
  });
});

describe('EventDetailComponent address', () => {
  let fixture: ComponentFixture<EventDetailComponent>;
  const address = { street: 'Carrer de Mallorca', postcode: '08013', city: 'Barcelona', region: 'Catalunya', country_code: 'ES' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EventDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({}) } } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate'], { url: '/run/7' }) },
      ],
    });
    fixture = TestBed.createComponent(EventDetailComponent);
    fixture.detectChanges();
  });
  afterEach(() => fixture.destroy());

  const request = () => TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/run/7'));
  const load = (changes: Partial<Event>): void => {
    request().flush({ ...new Event(7, 'Morning run'), start_time: '2027-01-09T09:30:00+01:00', ...changes });
    fixture.detectChanges();
  };
  const shown = () => (fixture.nativeElement as HTMLElement).querySelector('.detail-address')?.textContent;
  const structuredData = () => document.querySelectorAll('script[type="application/ld+json"]').length;

  it('is shown as approximate', () => {
    load({ address });
    expect(shown()).toBe('Near Carrer de Mallorca, 08013 Barcelona, Catalunya, Spain');
  });

  it('leaves out unknown parts', () => {
    load({ address: { street: '', postcode: '', city: 'Rupit', region: '', country_code: '' } });
    expect(shown()).toBe('Near Rupit');
  });

  for (const [reason, value] of [['there is none', null], ['the API does not send one', undefined], ['the city is unknown', { ...address, city: '' }]] as const) {
    it(`is not shown when ${reason}`, () => {
      load({ address: value });
      expect(shown()).toBeUndefined();
    });
  }

  it('is removed from the structured data on leaving the page', () => {
    load({ address });
    expect(structuredData()).toBe(1);
    fixture.destroy();
    expect(structuredData()).toBe(0);
  });

  it('does not reach the next page when the run loads too late', () => {
    const pending = request();
    fixture.destroy();
    expect(pending.cancelled).toBeTrue();
  });
});

describe('EventDetailComponent when an action fails', () => {
  let fixture: ComponentFixture<EventDetailComponent>;
  let http: HttpTestingController;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let el: HTMLElement;

  const tryAgain = 'Sorry, something went wrong while updating your attendance. Please try again.';
  const notRefreshed = "Your attendance was updated, but we couldn't refresh the list of runners.";
  const options = [{ id: 1, text: '5 km' }, { id: 2, text: '10 km' }];

  const open = (changes: Partial<Event> = {}, query = {}): void => {
    router = jasmine.createSpyObj('Router', ['navigate'], { url: '/run/7' });
    metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventAttended', 'eventDropped', 'eventDeleted']);
    TestBed.configureTestingModule({
      imports: [EventDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // Leaves out the map, which would load tiles.
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap(query) } } },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: true, getUser: { db_id: 3 } }) },
      ],
    });
    fixture = TestBed.createComponent(EventDetailComponent);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/run/7'))
      .flush({ ...new Event(7, 'Morning run'), creator_id: 3, creator_name: 'Zoe', start_time: '2999-01-09T09:30:00Z', ...changes });
    http.expectOne(req => req.url.endsWith('/run/7/ratings')).flush({ ratings: [], average: null });
    fixture.detectChanges();
  };

  beforeEach(() => jasmine.clock().install());
  afterEach(() => {
    jasmine.clock().uninstall();
    http.verify();
    fixture.destroy();
  });

  const request = (method: string, path: string) => http.expectOne(req => req.method === method && req.url.endsWith(path));
  const attendRequest = () => request('POST', '/run/7/attend');
  const dropRequest = () => request('DELETE', '/run/7/attend');
  const deleteRequest = () => request('DELETE', '/run/7');
  const attendanceRequest = () => request('GET', '/run/7/attendees');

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
  const loadAttendance = (attending: boolean, optionId: number | null = null): void => {
    attendanceRequest().flush({
      attendees: attending ? [{ name: 'Zoe', avatar_url: '' }] : [],
      is_attending: attending,
      my_option_id: optionId,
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
    expect(metrics.eventAttended).not.toHaveBeenCalled();

    click('.btn-attend');
    expect(alerts()).toEqual([]);
    succeed(attendRequest());
    loadAttendance(true);
    expect(alerts()).toEqual([]);
    expect(el.querySelector('.btn-drop')).not.toBeNull();
    expect(heading()).toBe('1 runner attending');
    expect(metrics.eventAttended).toHaveBeenCalledOnceWith(7);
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
    expect(metrics.eventDropped).toHaveBeenCalledOnceWith(7);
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
    open({ options });
    loadAttendance(true, 1);
    click('.btn-option:nth-child(2)');
    fail(attendRequest(), 0);
    loadAttendance(true, 1);
    expect(attendAlert()).toBe(tryAgain);
    expect(selectedOption()).toBe('5 km');

    click('.btn-option:nth-child(2)');
    fail(attendRequest(), 0);
    loadAttendance(true, 2);
    expect(alerts()).toEqual([]);
    expect(selectedOption()).toBe('10 km');
  });

  for (const [status, message] of [
    [401, 'Your session has expired. Please log in again.'],
    [403, 'This run has already taken place.'],
    [404, 'This run no longer exists.'],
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
    open({ options });
    loadAttendance(false);
    click('.btn-option:nth-child(2)');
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
    expect(metrics.eventAttended).toHaveBeenCalledTimes(1);
  });

  const busy = (selector: string) => el.querySelector(selector)!.getAttribute('aria-disabled') === 'true';

  it('shows that the options are unavailable until the change is saved', () => {
    open({ options });
    loadAttendance(false);
    click('.btn-option:nth-child(1)');
    expect(busy('.btn-option:nth-child(1)')).toBeTrue();
    expect(busy('.btn-option:nth-child(2)')).toBeTrue();
    click('.btn-option:nth-child(2)');

    succeed(attendRequest());
    afterDoubleClick();
    expect(busy('.btn-option:nth-child(2)')).toBeFalse();
    const firstReload = attendanceRequest();
    click('.btn-option:nth-child(2)');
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
      expect(heading()).toBe('1 runner attending');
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

  it('says that deleting failed until it works', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    open();
    loadAttendance(false);
    click('.btn-delete');
    fail(deleteRequest(), 500);
    expect(alerts()).toEqual(['Sorry, something went wrong while deleting this run. Please try again.']);
    expect(attendAlert()).toBeUndefined();
    expect(metrics.eventDeleted).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();

    click('.btn-delete');
    expect(alerts()).toEqual([]);
    succeed(deleteRequest());
    expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(7);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
  });
});

describe('EventDetailComponent with ?attend=true', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let location: Location;
  let metrics: jasmine.SpyObj<MetricsService>;

  const open = async (url: string, loggedIn = true): Promise<void> => {
    metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventDropped']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'run/:id', component: EventDetailComponent, title: 'Event' }]),
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: loggedIn, getUser: { db_id: 3 } }) },
      ],
    });
    // Leaves the map as an empty element, as it would load tiles.
    TestBed.overrideComponent(EventDetailComponent, { remove: { imports: [MapComponent] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    http = TestBed.inject(HttpTestingController);
    location = TestBed.inject(Location);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    // Fails if the run is requested more than once.
    http.expectOne(req => req.url.endsWith('/run/7'))
      .flush({ ...new Event(7, 'Morning run'), creator_name: 'Zoe', start_time: '2999-01-09T09:30:00Z' });
    harness.detectChanges();
    await harness.fixture.whenStable();
  };
  const loadAttendance = (attending: boolean): void => {
    http.expectOne(req => req.url.endsWith('/run/7/attendees')).flush({ attendees: [], is_attending: attending, my_option_id: null });
    harness.detectChanges();
  };
  const isAttendRequest = (req: { method: string, url: string }) => req.method === 'POST' && req.url.endsWith('/run/7/attend');

  it('joins once, and removes it from the address', async () => {
    await open('/run/7?attend=true');
    expect(location.path()).toBe('/run/7');
    expect(TestBed.inject(Router).url).toBe('/run/7');
    expect(TestBed.inject(Title).getTitle()).toBe('Morning run | Wivvus');
    expect(metrics.eventViewed).toHaveBeenCalledTimes(1);
    loadAttendance(false);
    http.expectOne(isAttendRequest).flush({});
    loadAttendance(true);
    expect(harness.routeNativeElement!.querySelector('.btn-drop')).not.toBeNull();
    http.expectNone(isAttendRequest);
  });

  it('replaces the history entry', async () => {
    await open('/run/7?attend=true');
    const urls: (string | undefined)[] = [];
    const subscription = location.subscribe(e => urls.push(e.url));
    location.back();
    subscription.unsubscribe();
    expect(urls).toEqual(['']);
  });

  it('keeps the other query parameters and the fragment', async () => {
    await open('/run/7?ref=x&attend=true&lang=en#attendees');
    expect(location.path(true)).toBe('/run/7?ref=x&lang=en#attendees');
  });

  it('removes it for someone who is already attending', async () => {
    await open('/run/7?attend=true');
    loadAttendance(true);
    expect(location.path()).toBe('/run/7');
    http.expectNone(isAttendRequest);
  });

  it('removes it for someone who is logged out', async () => {
    await open('/run/7?attend=true', false);
    expect(location.path()).toBe('/run/7');
    http.expectNone(isAttendRequest);
  });
});
