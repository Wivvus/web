import { PLATFORM_ID } from '@angular/core';
import { HttpErrorResponse, HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app/app.routes';
import { AdminService } from '../../services/admin/admin.service';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';

for (const address of ['/admin', '/admin?q=hill&page=2', '/admin/run/7/edit', '/admin/ride/7/edit?page=2', '/admin/users?page=2', '/admin/user/7']) describe(address, () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let metrics: jasmine.SpyObj<MetricsService>;
  let loggedIn: boolean;

  beforeEach(() => {
    loggedIn = true;
    metrics = jasmine.createSpyObj('MetricsService', ['notFoundHit']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { isAuthenticated: () => loggedIn, getUser: () => null } },
        { provide: MetricsService, useValue: metrics },
      ],
    });
  });

  afterEach(() => http.verify());

  const open = async (): Promise<void> => {
    harness = await RouterTestingHarness.create(address);
    http = TestBed.inject(HttpTestingController);
  };
  const answer = (body: object, status = 200): void => {
    http.expectOne(req => req.url.endsWith('/user/profile')).flush(body, { status, statusText: 'Status' });
    harness.detectChanges();
  };
  const el = () => harness.routeNativeElement!;
  const isPanelRequest = (req: HttpRequest<unknown>) => /\/(admin\/(events|users\/search|user\/7)|run\/7|ride\/7)$/.test(req.url.split('?')[0]);
  const expectPanel = (): void => {
    const page = address.includes('edit') ? 'edit-event, ride-form' : address.includes('users') ? 'admin-users' : address.includes('user') ? 'admin-user' : 'admin-events';
    expect(el().querySelector(page)).not.toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Admin | Wivvus');
  };
  const heading = () => el().querySelector('h1')?.textContent;
  const alert = () => el().querySelector('[role="alert"]')?.textContent;
  const retryButton = () => el().querySelector<HTMLButtonElement>('.btn-retry')!;
  const expectNotFound = (): void => {
    expect(el().querySelector('app-not-found')).not.toBeNull();
    expect(el().querySelector('app-header')).toBeNull();
    expect(heading()).toBeUndefined();
    expect(TestBed.inject(Title).getTitle()).toBe('Page not found');
    expect(TestBed.inject(Router).url).toBe(address);
    expect(metrics.notFoundHit).toHaveBeenCalledOnceWith(address);
  };

  it('shows the panel to an admin, and never "page not found"', async () => {
    await open();
    expect(el().querySelector('app-not-found')).toBeNull();
    expect(heading()).toBeUndefined();
    expect(TestBed.inject(Title).getTitle()).toBe('Wivvus');
    http.expectNone(isPanelRequest);
    answer({ role: 'admin' });
    http.expectOne(isPanelRequest);
    expectPanel();
    expect(metrics.notFoundHit).not.toHaveBeenCalled();
  });

  for (const [name, body, status] of [
    ['someone else', { role: 'user' }, 200],
    ['an answer without a role', {}, 200],
    ['a login that is no longer valid', { error: 'User not found' }, 401],
  ] as const) {
    it(`does not exist for ${name}`, async () => {
      await open();
      answer(body, status);
      expectNotFound();
    });
  }

  it('does not exist for visitors, without asking the API', async () => {
    loggedIn = false;
    await open();
    http.expectNone(() => true);
    expectNotFound();
  });

  it('stops existing when the API says that the user is no longer an admin', async () => {
    await open();
    answer({ role: 'admin' });
    http.expectOne(isPanelRequest);
    TestBed.inject(AdminService).handleRefusal(new HttpErrorResponse({ status: 403 }));
    harness.detectChanges();
    expectNotFound();
  });

  it('says that loading failed until it works', async () => {
    await open();
    answer({}, 500);
    expect(alert()).toBe("Sorry, we couldn't load this page.");
    expect(heading()).toBeUndefined();
    expect(el().querySelector('app-not-found')).toBeNull();

    retryButton().click();
    retryButton().click();
    harness.detectChanges();
    expect(retryButton().textContent).toBe('Loading…');
    answer({}, 500);
    expect(alert()).toBe("Sorry, we couldn't load this page.");
    expect(retryButton().textContent).toBe('Try again');

    retryButton().click();
    answer({ role: 'admin' });
    http.expectOne(isPanelRequest);
    expect(alert()).toBeUndefined();
    expectPanel();
  });

  it('ignores a late answer after leaving', async () => {
    await open();
    const request = http.expectOne(req => req.url.endsWith('/user/profile'));
    await harness.navigateByUrl('/not/a/page');
    expect(request.cancelled).toBeTrue();
    expect(TestBed.inject(Title).getTitle()).toBe('Page not found');
  });

  it('is a 404 on the server, which leaves the rest to the browser', async () => {
    const response = jasmine.createSpyObj('Response', ['status']);
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    TestBed.overrideProvider(SSR_RESPONSE, { useValue: response });
    loggedIn = false;
    await open();
    expect(response.status).toHaveBeenCalledOnceWith(404);
    http.expectNone(() => true);
    expect(el().querySelector('.empty-state')?.textContent).toBe('Loading…');
    expect(el().querySelector('app-not-found')).toBeNull();
    expect(heading()).toBeUndefined();
    expect(TestBed.inject(Title).getTitle()).toBe('Wivvus');
  });
});
