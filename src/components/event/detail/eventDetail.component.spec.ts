import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { EventDetailComponent } from './eventDetail.component';
import { RideDetailComponent } from '../../ride/detail/rideDetail.component';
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
