import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import { AuthService } from '../services/authentication/auth.service';
import { CookieChoice, CookieChoiceService } from '../services/cookie-choice/cookie-choice.service';
import { MetricsService } from '../services/metrics/metrics.service';
import { SiteService } from '../services/site/site.service';
import { SAME_PAGE } from '../utils/same-page';

@Component({ standalone: true, template: 'Stub page' })
class StubPageComponent {}

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let router: Router;
  let auth: jasmine.SpyObj<AuthService>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let choice$: BehaviorSubject<CookieChoice>;
  const user = { sub: '3', db_id: 3, email: 'ana@example.test', name: 'Ana', picture: '' };

  const configure = (sport: 'ride' | null) => {
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'logout', 'getUser', 'refresh']);
    auth.getUser.and.returnValue(user);
    choice$ = new BehaviorSubject<CookieChoice>(null);
    metrics = jasmine.createSpyObj('MetricsService', ['consentGiven', 'consentMissing', 'pageViewed']);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([
          { path: 'events/:id', redirectTo: 'run/:id' },
          { path: '**', component: StubPageComponent },
        ]),
        { provide: AuthService, useValue: auth },
        { provide: MetricsService, useValue: metrics },
        { provide: CookieChoiceService, useValue: { choice$ } },
        { provide: SiteService, useValue: { sport } },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
  };
  beforeEach(() => configure(null));

  it('shows the page for the current route', async () => {
    expect(fixture.nativeElement.textContent).not.toContain('Stub page');
    await router.navigateByUrl('/run/5');
    expect(fixture.nativeElement.textContent).toContain('Stub page');
  });

  it('catches up with logins on other tabs and sites when returning to the page', () => {
    for (const event of [new FocusEvent('focus'), new PageTransitionEvent('pageshow')]) window.dispatchEvent(event);
    document.dispatchEvent(new CustomEvent('visibilitychange'));
    expect(auth.refresh).toHaveBeenCalledTimes(3);
  });

  it('says when the browser does not store the login', () => {
    const notice = () => fixture.nativeElement.querySelector('.login-unsaved')?.textContent;
    expect(notice()).toBeUndefined();
    (auth as any).loginUnsaved = true;
    fixture.detectChanges();
    expect(notice()).toContain('Your browser is blocking cookies');
  });

  it('has a link to the cookies page on every page', async () => {
    const link = () => fixture.nativeElement.querySelector('footer a').getAttribute('href');
    expect(link()).toBe('/cookies');
    await router.navigateByUrl('/login');
    expect(link()).toBe('/cookies');
  });

  it('starts metrics only after consent, and then counts the open page', async () => {
    await router.navigateByUrl('/run/5');
    expect(metrics.consentMissing).toHaveBeenCalledOnceWith(true);
    expect(metrics.consentGiven).not.toHaveBeenCalled();
    metrics.pageViewed.calls.reset();

    choice$.next('accepted');
    expect(metrics.consentGiven).toHaveBeenCalledOnceWith(user);
    expect(metrics.pageViewed.calls.allArgs()).toEqual([['/run/5']]);

    choice$.next('rejected');
    expect(metrics.consentMissing).toHaveBeenCalledTimes(2);
    expect(metrics.pageViewed).toHaveBeenCalledTimes(1);
  });

  it('leaves the cookies of other sites alone while a sport site has no choice', () => {
    metrics.consentMissing.calls.reset();
    TestBed.resetTestingModule();
    configure('ride');
    choice$.next('rejected');
    choice$.next(null);
    expect(metrics.consentMissing.calls.allArgs()).toEqual([[false], [true], [false]]);
  });

  it('leaves the first page view to the navigation when consent was given earlier', async () => {
    choice$.next('accepted');
    expect(metrics.pageViewed).not.toHaveBeenCalled();
    await router.navigateByUrl('/run/5');
    expect(metrics.pageViewed.calls.allArgs()).toEqual([['/run/5']]);
  });

  it('records each page view, after redirects', async () => {
    await router.navigateByUrl('/login');
    await router.navigateByUrl('/events/5');
    expect(metrics.pageViewed.calls.allArgs()).toEqual([['/login'], ['/run/5']]);
  });

  it('does not record a page view when only the address is tidied', async () => {
    await router.navigateByUrl('/run/5?attend=true');
    await router.navigateByUrl('/run/5', { info: SAME_PAGE });
    expect(metrics.pageViewed.calls.allArgs()).toEqual([['/run/5?attend=true']]);
  });

  it('sends the user back to the current page after login', async () => {
    await router.navigateByUrl('/run/5');
    const navigate = spyOn(router, 'navigate');
    fixture.componentInstance.goToLogin();
    expect(navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { returnUrl: '/run/5' } });
  });

  ['/run/create', '/run/5/edit', '/padel/create', '/padel/5/edit', '/admin?page=2'].forEach(url => {
    it(`goes home on logout from ${url}`, async () => {
      await router.navigateByUrl(url);
      fixture.componentInstance.logout();
      expect(auth.logout).toHaveBeenCalledOnceWith('/');
    });
  });

  it('stays on a public page on logout', async () => {
    await router.navigateByUrl('/run/5');
    fixture.componentInstance.logout();
    expect(auth.logout).toHaveBeenCalledOnceWith('/run/5');
  });
});
