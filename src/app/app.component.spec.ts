import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { AuthService } from '../services/authentication/auth.service';
import { MetricsService } from '../services/metrics/metrics.service';
import { SAME_PAGE } from '../utils/same-page';

@Component({ standalone: true, template: 'Stub page' })
class StubPageComponent {}

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let router: Router;
  let auth: jasmine.SpyObj<AuthService>;
  let metrics: jasmine.SpyObj<MetricsService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'logout', 'getUser', 'refresh']);
    metrics = jasmine.createSpyObj('MetricsService', ['init', 'pageViewed', 'syncIdentity']);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([
          { path: 'events/:id', redirectTo: 'run/:id' },
          { path: '**', component: StubPageComponent },
        ]),
        { provide: AuthService, useValue: auth },
        { provide: MetricsService, useValue: metrics },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
  });

  it('shows the page for the current route', async () => {
    expect(fixture.nativeElement.textContent).not.toContain('Stub page');
    await router.navigateByUrl('/run/5');
    expect(fixture.nativeElement.textContent).toContain('Stub page');
  });

  it('catches up with logins on other tabs and sites when returning to the page', () => {
    expect(metrics.syncIdentity).toHaveBeenCalledTimes(1);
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

  it('starts metrics once and records each page view, after redirects', async () => {
    await router.navigateByUrl('/login');
    await router.navigateByUrl('/events/5');
    expect(metrics.init).toHaveBeenCalledTimes(1);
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

  ['/run/create', '/run/5/edit'].forEach(url => {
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
