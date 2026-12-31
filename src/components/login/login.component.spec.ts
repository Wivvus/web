import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { SiteService } from '../../services/site/site.service';
import { useSites } from '../../utils/sites.testing';

describe('LoginComponent password reset', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: false }) },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['passwordResetRequested']) },
      ],
    });
    fixture = TestBed.createComponent(LoginComponent);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    fixture.componentInstance.emailLogin = true;
    fixture.componentInstance.forgotMode = true;
    fixture.componentInstance.forgotEmail = 'zoe@example.com';
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const submit = () => {
    el.querySelector<HTMLButtonElement>('.btn-email-submit')!.click();
    fixture.detectChanges();
    return http.expectOne({ method: 'POST' });
  };

  const message = () => el.querySelector('[role=status]')?.textContent;
  const error = () => el.querySelector('.auth-error[role=alert]')?.textContent;
  const form = () => el.querySelector('.email-form');

  it("shows the API's message when too many emails were requested", () => {
    submit().flush({ error: 'Too many emails requested.' }, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(error()).toBe('Too many emails requested.');
    expect(form()).not.toBeNull();
    expect(el.querySelector<HTMLButtonElement>('.btn-email-submit')!.disabled).toBeFalse();

    const retry = submit();
    expect(error()).toBeUndefined();
    retry.flush({});
    fixture.detectChanges();
    expect(message()).toBe('Check your email for a reset link.');
  });

  it('clears the message when the form is opened again', () => {
    submit().flush({ error: 'Too many emails requested.' }, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(error()).toBe('Too many emails requested.');

    el.querySelector<HTMLElement>('.forgot-link span')!.click(); // Back to sign in
    fixture.detectChanges();
    expect(error()).toBeUndefined();
    el.querySelector<HTMLElement>('.forgot-link span')!.click(); // Forgot password?
    fixture.detectChanges();
    expect(fixture.componentInstance.forgotMode).toBeTrue();
    expect(error()).toBeUndefined();
  });

  it("shows the API's message when the address isn't valid", () => {
    submit().flush({ error: 'Please enter a valid email address' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(error()).toBe('Please enter a valid email address');
    expect(form()).not.toBeNull();
    expect(el.querySelector<HTMLButtonElement>('.btn-email-submit')!.disabled).toBeFalse();
  });

  for (const status of [400, 429]) {
    it(`shows a message when a ${status} has none`, () => {
      submit().flush(null, { status, statusText: 'Refused' });
      fixture.detectChanges();
      expect(error()).toBe("We couldn't send a reset email. Check the address, or try again later.");
      expect(form()).not.toBeNull();
    });
  }

  it('shows the usual message after other errors', () => {
    submit().flush({ error: 'failed to send reset email' }, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();
    expect(message()).toBe('Check your email for a reset link.');
    expect(form()).toBeNull();
  });
});

describe('LoginComponent return address', () => {
  useSites('run', 'ride');

  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let leave: jasmine.Spy;
  let route: { snapshot: { queryParamMap: ParamMap } };

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'loginWithEmail', 'handleLocalAuthResponse', 'startGoogleLogin', 'returnAddress']);
    auth.returnAddress.and.callFake(url => url);
    auth.isAuthenticated.and.returnValue(false);
    auth.loginWithEmail.and.returnValue(of({ token: 't', user: { id: 3 } }));
    route = { snapshot: { queryParamMap: convertToParamMap({}) } };
    router = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route },
        { provide: AuthService, useValue: auth },
        { provide: MetricsService, useValue: {} },
      ],
    });
    leave = spyOn(TestBed.inject(SiteService), 'leave');
    sessionStorage.removeItem('login_returned_at');
  });
  afterEach(() => sessionStorage.removeItem('login_returned_at'));

  const open = (returnUrl?: string): ComponentFixture<LoginComponent> => {
    route.snapshot.queryParamMap = convertToParamMap(returnUrl ? { returnUrl } : {});
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture;
  };

  it('says why the page opened, instead of the usual line', () => {
    route.snapshot.queryParamMap = convertToParamMap({ message: 'You need to log in to join this run' });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('p[role=alert]')!.textContent).toBe('You need to log in to join this run');
    expect(el.querySelector('.login-subtitle')).toBeNull();
    expect(open().nativeElement.querySelector('.login-subtitle').textContent).toBe('Sign in to continue');
  });

  it('is used after logging in', () => {
    open('/run/7?attend=true').componentInstance.submitEmailLogin();
    expect(auth.handleLocalAuthResponse).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7?attend=true', { replaceUrl: true });
  });

  it('is not used if it is on another site', () => {
    open('//evil.example').componentInstance.submitEmailLogin();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/', { replaceUrl: true });
  });

  it('is not remembered when the login is abandoned', () => {
    open('/run/7?attend=true').destroy();
    open().componentInstance.submitEmailLogin();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/', { replaceUrl: true });
  });

  it('is kept while signing up', () => {
    open('/run/7?attend=true').componentInstance.goToRegister();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/register'], { queryParamsHandling: 'preserve' });
  });

  it('drops the login page from the history when signing in with Google', () => {
    auth.startGoogleLogin.and.returnValue('https://accounts.google.com/x');
    open('/run/7?attend=true').componentInstance.googleSignIn();
    expect(auth.startGoogleLogin).toHaveBeenCalledOnceWith('/run/7?attend=true');
    expect(leave).toHaveBeenCalledOnceWith('https://accounts.google.com/x', { replace: true });
  });

  it('says why signing in with Google does not work', () => {
    auth.startGoogleLogin.and.returnValue(null);
    const fixture = open('/run/7');
    fixture.nativeElement.querySelector('.btn-google').click();
    fixture.detectChanges();
    expect(leave).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.auth-error[role=alert]').textContent).toContain('your browser is blocking cookies');
  });

  it('is replaced when a sport site would not know about the login', () => {
    auth.returnAddress.and.returnValue('https://wivvus.com/ride/7?attend=true');
    const url = 'https://cycle.wivvus.com/ride/7?attend=true';
    open(url).componentInstance.submitEmailLogin();
    auth.isAuthenticated.and.returnValue(true);
    open(url);
    expect(auth.returnAddress.calls.allArgs()).toEqual([[url], [url]]);
    expect(router.navigateByUrl.calls.allArgs().map(args => args[0])).toEqual(Array(2).fill('/ride/7?attend=true'));
    expect(leave).not.toHaveBeenCalled();
  });

  it('can be on a sport site', () => {
    open('https://cycle.wivvus.com/ride/7?attend=true').componentInstance.submitEmailLogin();
    expect(leave).toHaveBeenCalledOnceWith('https://cycle.wivvus.com/ride/7?attend=true', { replace: true });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  describe('when already logged in', () => {
    beforeEach(() => auth.isAuthenticated.and.returnValue(true));

    it('is used straight away', () => {
      open('/run/7?attend=true');
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7?attend=true', { replaceUrl: true });
    });

    it('goes home without one', () => {
      open();
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/', { replaceUrl: true });
    });

    it('stops when a sport site sends the person straight back', () => {
      const url = 'https://run.wivvus.com/run/create';
      open(url).destroy();
      expect(leave).toHaveBeenCalledOnceWith(url, { replace: true });
      open(url).destroy();
      expect(leave).toHaveBeenCalledTimes(1);
      expect(router.navigate).toHaveBeenCalledOnceWith(['/'], { replaceUrl: true, state: { message: jasmine.stringContaining("You're logged in here") } });

      sessionStorage.setItem('login_returned_at', String(Date.now() - 31_000));
      open(url);
      expect(leave).toHaveBeenCalledTimes(2);
    });
  });
});
