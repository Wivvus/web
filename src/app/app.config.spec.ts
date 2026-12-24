import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from './app.config';
import { EditEventComponent } from '../components/event/edit/editEvent.component';
import { EventDetailComponent } from '../components/event/detail/eventDetail.component';
import { MapComponent } from '../components/map/map.component';
import { Event } from '../models/event.model';
import { AuthService } from '../services/authentication/auth.service';
import { MetricsService } from '../services/metrics/metrics.service';

describe('Going from one run to another', () => {
  const FUTURE = '2999-01-09T09:30:00Z';
  const PAST = '2001-01-09T09:30:00Z';
  const address = { street: '', postcode: '08013', city: 'Barcelona', region: '', country_code: 'ES' };
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        // The app's client would use fetch rather than the testing backend.
        { provide: HttpClient, useFactory: (backend: HttpBackend) => new HttpClient(backend), deps: [HttpBackend] },
        { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: true, getUser: { db_id: 3 } }) },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventEdited', 'eventDeleted']) },
      ],
    });
    // Leaves the map as an empty element, as it would load tiles.
    for (const page of [EventDetailComponent, EditEventComponent]) {
      TestBed.overrideComponent(page, { remove: { imports: [MapComponent] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    }
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  const el = () => harness.routeNativeElement!;
  const title = () => TestBed.inject(Title).getTitle();
  const request = (id: number, method = 'GET') => http.expectOne(req => req.method === method && req.url.endsWith(`/run/${id}`));
  const answer = (req: ReturnType<typeof request>, id: number, changes: Partial<Event> = {}): void => {
    req.flush({ ...new Event(id, `Run ${id}`), creator_id: 3, creator_name: 'Zoe', start_time: FUTURE, location: { lat: 41, long: 2 }, ...changes });
    harness.detectChanges();
  };
  const structuredData = () => Array.from(document.querySelectorAll('script[type="application/ld+json"]'), s => JSON.parse(s.textContent!).name);
  const property = (name: string) => document.querySelector(`meta[property="${name}"]`)?.getAttribute('content');

  it('shows the run in the address, with its own details', async () => {
    await harness.navigateByUrl('/run/1');
    answer(request(1), 1, { address });
    expect(structuredData()).toEqual(['Run 1']);

    await harness.navigateByUrl('/run/2');
    expect(el().textContent).not.toContain('Run 1');
    expect(structuredData()).toEqual([]);
    answer(request(2), 2);
    expect(el().querySelector('.event-title')!.textContent).toBe('Run 2');
    expect(title()).toBe('Run 2 | Wivvus');
    expect(property('og:title')).toBe('Run 2');
    expect(property('og:url')).toMatch(/\/run\/2$/);
    expect(structuredData()).toEqual([]);
  });

  for (const page of ['', '/edit', '/review']) {
    it(`ignores a late answer for the first run on /run/:id${page}`, async () => {
      await harness.navigateByUrl(`/run/1${page}`);
      const first = request(1);
      await harness.navigateByUrl(`/run/2${page}`);
      expect(first.cancelled).toBeTrue();
      request(2);
    });
  }

  it('keeps the page when only the query parameters or the fragment change', async () => {
    const page = await harness.navigateByUrl('/run/1');
    answer(request(1), 1);
    expect(await harness.navigateByUrl('/run/1?ref=x')).toBe(page);
    expect(await harness.navigateByUrl('/run/1?ref=x#top')).toBe(page);
    http.expectNone(req => req.url.endsWith('/run/1'));
  });

  it('edits and saves the run in the address', async () => {
    await harness.navigateByUrl('/run/1/edit');
    answer(request(1), 1);
    await harness.navigateByUrl('/run/2/edit');
    answer(request(2), 2);
    await harness.fixture.whenStable();
    expect(el().querySelector<HTMLInputElement>('#name')!.value).toBe('Run 2');
    el().querySelector<HTMLButtonElement>('.btn-submit')!.click();
    expect(request(2, 'PUT').request.body.name).toBe('Run 2');
  });

  it('rates the run in the address', async () => {
    await harness.navigateByUrl('/run/1/review');
    answer(request(1), 1, { start_time: PAST, creator_id: 4 });
    el().querySelector<HTMLButtonElement>('.star:last-child')!.click();
    await harness.navigateByUrl('/run/2/review');
    answer(request(2), 2, { start_time: PAST, creator_id: 4 });
    expect(title()).toBe('Rate: Run 2');
    expect(el().querySelector('.star.active')).toBeNull();
  });

  for (const outcome of ['works', 'fails'] as const) {
    it(`stays on the next run when saving the first one ${outcome} late`, async () => {
      await harness.navigateByUrl('/run/1/edit');
      answer(request(1), 1);
      el().querySelector<HTMLButtonElement>('.btn-submit')!.click();
      const saving = request(1, 'PUT');
      await harness.navigateByUrl('/run/2/edit');
      const navigate = spyOn(router, 'navigate');
      expect(saving.cancelled).toBeFalse();
      saving.flush({}, outcome === 'works' ? undefined : { status: 401, statusText: 'Unauthorized' });
      expect(navigate).not.toHaveBeenCalled();
    });
  }

  it('stays on the next run when deleting the first one finishes late', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    await harness.navigateByUrl('/run/1');
    answer(request(1), 1);
    el().querySelector<HTMLButtonElement>('.btn-delete')!.click();
    const deleting = request(1, 'DELETE');
    await harness.navigateByUrl('/run/2');
    const navigate = spyOn(router, 'navigate');
    deleting.flush({});
    expect(navigate).not.toHaveBeenCalled();
  });
});
