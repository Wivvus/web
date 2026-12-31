import { CUSTOM_ELEMENTS_SCHEMA, PLATFORM_ID } from '@angular/core';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventDetailComponent } from './eventDetail.component';
import { EventPageComponent } from '../page/eventPage.component';
import { MapComponent } from '../../map/map.component';
import { RideDetailComponent } from '../../ride/detail/rideDetail.component';
import { environment } from '../../../environments/environment.development';
import { Event, plainOption } from '../../../models/event.model';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SSR_RESPONSE } from '../../../tokens/ssr.tokens';

for (const [sport, component] of [['run', EventDetailComponent], ['ride', RideDetailComponent]] as const) {
  describe(`The ${sport} page when the ${sport} fails to load`, () => {
    let fixture: ComponentFixture<EventDetailComponent | RideDetailComponent>;
    let router: jasmine.SpyObj<Router>;
    let response: { status: jasmine.Spy };

    function failToLoad(platform: 'server' | 'browser', status: number): void {
      router = jasmine.createSpyObj('Router', ['navigate'], { url: `/${sport}/7` });
      response = { status: jasmine.createSpy('status') };
      const params = convertToParamMap({ id: '7' });
      TestBed.configureTestingModule({
        imports: [component],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: platform },
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params, queryParamMap: convertToParamMap({}) } } },
          { provide: Router, useValue: router },
          { provide: SSR_RESPONSE, useValue: platform === 'server' ? response : null },
        ],
      });
      fixture = TestBed.createComponent<EventDetailComponent | RideDetailComponent>(component);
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

    it('serves the not found page with a 404 when the event does not exist', () => {
      failToLoad('server', 404);
      expect(response.status).toHaveBeenCalledOnceWith(404);
      expect(notFoundPage()).not.toBeNull();
    });

    it('says in the browser too that the event does not exist', () => {
      failToLoad('browser', 404);
      expect(router.navigate).not.toHaveBeenCalled();
      expect(notFoundPage()!.textContent).toContain(`looking for that ${sport}`);
      expect(TestBed.inject(Title).getTitle()).toBe(`${sport === 'run' ? 'Run' : 'Ride'} Not Found | Wivvus`);
    });

    for (const [reason, status] of [['is failing', 500], ['is unreachable', 0]] as const) {
      it(`serves a 503 when the API ${reason}`, () => {
        failToLoad('server', status);
        expect(response.status).toHaveBeenCalledOnceWith(503);
        expect(notFoundPage()).toBeNull();
      });
    }

    it('goes to the home page in the browser when the API is failing', () => {
      failToLoad('browser', 500);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
      expect(notFoundPage()).toBeNull();
    });
  });
}

for (const [sport, component] of [['run', EventDetailComponent], ['ride', RideDetailComponent]] as const) {
  describe(`The ${sport} page's address`, () => {
    let fixture: ComponentFixture<EventDetailComponent | RideDetailComponent>;
    const address = { street: 'Carrer de Mallorca', postcode: '08013', city: 'Barcelona', region: 'Catalunya', country_code: 'ES' };

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [component],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({}) } } },
          { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate'], { url: `/${sport}/7` }) },
        ],
      });
      fixture = TestBed.createComponent<EventDetailComponent | RideDetailComponent>(component);
      fixture.detectChanges();
    });
    afterEach(() => fixture.destroy());

    const request = () => TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith(`/${sport}/7`));
    const load = (changes: Partial<Event>): void => {
      request().flush({ ...new Event(7, 'Morning outing'), sport, start_time: '2027-01-09T09:30:00+01:00', ...changes });
      fixture.detectChanges();
    };
    const shown = () => (fixture.nativeElement as HTMLElement).querySelector('.detail-address')?.textContent;
    const structuredData = () => Array.from(document.querySelectorAll('script[type="application/ld+json"]'), script => JSON.parse(script.textContent!));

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

    it('is in the structured data until leaving the page', () => {
      load({ address });
      expect(structuredData().map(data => data.url)).toEqual([`${environment.appUrl}/${sport}/7`]);
      expect(structuredData()[0].location.address.addressLocality).toBe('Barcelona');
      fixture.destroy();
      expect(structuredData()).toEqual([]);
    });

    it('does not reach the next page when the event loads too late', () => {
      const pending = request();
      fixture.destroy();
      expect(pending.cancelled).toBeTrue();
    });
  });
}

for (const [sport, component] of [['run', EventDetailComponent], ['ride', RideDetailComponent]] as const) {
  describe(`The ${sport} page with ?attend=true`, () => {
    let harness: RouterTestingHarness;
    let http: HttpTestingController;
    let location: Location;
    let metrics: jasmine.SpyObj<MetricsService>;

    const open = async (url: string, loggedIn = true, sign_up_options = [plainOption()]): Promise<void> => {
      metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventDropped']);
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([{ path: `${sport}/:id`, component, title: 'Event' }]),
          { provide: MetricsService, useValue: metrics },
          { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: loggedIn, getUser: { db_id: 3 } }) },
        ],
      });
      // Leaves the map as an empty element, as it would load tiles.
      TestBed.overrideComponent(EventPageComponent, { remove: { imports: [MapComponent] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
      http = TestBed.inject(HttpTestingController);
      location = TestBed.inject(Location);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      await harness.fixture.whenStable();
      // Fails if the event is requested more than once.
      http.expectOne(req => req.url.endsWith(`/${sport}/7`))
        .flush({ ...new Event(7, 'Morning outing'), sport, creator_name: 'Zoe', start_time: '2999-01-09T09:30:00Z', sign_up_options });
      harness.detectChanges();
      await harness.fixture.whenStable();
    };
    const loadAttendance = (attending: boolean, sign_up_options = [plainOption()]): void => {
      http.expectOne(req => req.url.endsWith(`/${sport}/7/attendees`)).flush({ attendees: [], is_attending: attending, my_option_id: null, sign_up_options });
      harness.detectChanges();
    };
    const isAttendRequest = (req: { method: string, url: string }) => req.method === 'POST' && req.url.endsWith(`/${sport}/7/attend`);

    it('joins once, and removes it from the address', async () => {
      await open(`/${sport}/7?attend=true`);
      expect(location.path()).toBe(`/${sport}/7`);
      expect(TestBed.inject(Router).url).toBe(`/${sport}/7`);
      expect(TestBed.inject(Title).getTitle()).toBe('Morning outing | Wivvus');
      expect(metrics.eventViewed).toHaveBeenCalledTimes(1);
      loadAttendance(false);
      http.expectOne(isAttendRequest).flush({});
      loadAttendance(true);
      expect(harness.routeNativeElement!.querySelector('.btn-drop')).not.toBeNull();
      http.expectNone(isAttendRequest);
    });

    it('replaces the history entry', async () => {
      await open(`/${sport}/7?attend=true`);
      const urls: (string | undefined)[] = [];
      const subscription = location.subscribe(e => urls.push(e.url));
      location.back();
      subscription.unsubscribe();
      expect(urls).toEqual(['']);
    });

    it('keeps the other query parameters and the fragment', async () => {
      await open(`/${sport}/7?ref=x&attend=true&lang=en#attendees`);
      expect(location.path(true)).toBe(`/${sport}/7?ref=x&lang=en#attendees`);
    });

    it('joins once with the picked option, and removes that from the address too', async () => {
      const options = [{ ...plainOption(), id: 1, text: '5 km' }, { ...plainOption(), id: 2, text: '10 km' }];
      await open(`/${sport}/7?ref=x&attend=true&option=2&lang=en#attendees`, true, options);
      expect(location.path(true)).toBe(`/${sport}/7?ref=x&lang=en#attendees`);
      expect(metrics.eventViewed).toHaveBeenCalledTimes(1);
      loadAttendance(false, options);
      const request = http.expectOne(isAttendRequest);
      expect(request.request.body).toEqual({ option_id: 2 });
      request.flush({});
      loadAttendance(true, options);
      http.expectNone(isAttendRequest);
    });

    it('removes it for someone who is already attending', async () => {
      await open(`/${sport}/7?attend=true`);
      loadAttendance(true);
      expect(location.path()).toBe(`/${sport}/7`);
      http.expectNone(isAttendRequest);
    });

    it('removes it for someone who is logged out', async () => {
      await open(`/${sport}/7?attend=true`, false);
      expect(location.path()).toBe(`/${sport}/7`);
      http.expectNone(isAttendRequest);
    });
  });
}
