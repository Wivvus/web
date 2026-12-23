import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { EventDetailComponent } from './eventDetail.component';
import { RideDetailComponent } from '../../ride/detail/rideDetail.component';
import { environment } from '../../../environments/environment.development';
import { Event } from '../../../models/event.model';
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
