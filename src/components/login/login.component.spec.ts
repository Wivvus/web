import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';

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

  const message = () => el.querySelector('.login-message')?.textContent;
  const form = () => el.querySelector('.email-form');

  it("shows the API's message when too many emails were requested", () => {
    submit().flush({ error: 'Too many emails requested.' }, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(message()).toBe('Too many emails requested.');
    expect(form()).not.toBeNull();
    expect(el.querySelector<HTMLButtonElement>('.btn-email-submit')!.disabled).toBeFalse();

    const retry = submit();
    expect(message()).toBeUndefined();
    retry.flush({});
    fixture.detectChanges();
    expect(message()).toBe('Check your email for a reset link.');
  });

  it('clears the message when the form is opened again', () => {
    submit().flush({ error: 'Too many emails requested.' }, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(message()).toBe('Too many emails requested.');

    el.querySelector<HTMLElement>('.forgot-link span')!.click(); // Back to sign in
    fixture.detectChanges();
    expect(message()).toBeUndefined();
    el.querySelector<HTMLElement>('.forgot-link span')!.click(); // Forgot password?
    fixture.detectChanges();
    expect(fixture.componentInstance.forgotMode).toBeTrue();
    expect(message()).toBeUndefined();
  });

  it("shows the API's message when the address isn't valid", () => {
    submit().flush({ error: 'Please enter a valid email address' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(message()).toBe('Please enter a valid email address');
    expect(form()).not.toBeNull();
    expect(el.querySelector<HTMLButtonElement>('.btn-email-submit')!.disabled).toBeFalse();
  });

  for (const status of [400, 429]) {
    it(`shows a message when a ${status} has none`, () => {
      submit().flush(null, { status, statusText: 'Refused' });
      fixture.detectChanges();
      expect(message()).toBe("We couldn't send a reset email. Check the address, or try again later.");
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
  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let route: { snapshot: { queryParamMap: ParamMap } };

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'loginWithEmail', 'handleLocalAuthResponse', 'startGoogleLogin']);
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
  });

  const open = (returnUrl?: string): ComponentFixture<LoginComponent> => {
    route.snapshot.queryParamMap = convertToParamMap(returnUrl ? { returnUrl } : {});
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture;
  };

  it('is used after logging in', () => {
    open('/run/7?attend=true').componentInstance.submitEmailLogin();
    expect(auth.handleLocalAuthResponse).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7?attend=true');
  });

  it('is not used if it is on another site', () => {
    open('//evil.example').componentInstance.submitEmailLogin();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/');
  });

  it('is not remembered when the login is abandoned', () => {
    open('/run/7?attend=true').destroy();
    open().componentInstance.submitEmailLogin();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/');
  });

  it('is kept while signing up', () => {
    open('/run/7?attend=true').componentInstance.goToRegister();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/register'], { queryParamsHandling: 'preserve' });
  });

  it('says why signing in with Google does not work', () => {
    auth.startGoogleLogin.and.returnValue(null);
    const fixture = open('/run/7');
    fixture.nativeElement.querySelector('.btn-google').click();
    fixture.detectChanges();
    expect(auth.startGoogleLogin).toHaveBeenCalledOnceWith('/run/7');
    expect(fixture.nativeElement.querySelector('.login-message').textContent).toContain('your browser is blocking cookies');
  });

  it('is not used when already logged in', () => {
    auth.isAuthenticated.and.returnValue(true);
    open('/run/7?attend=true');
    expect(router.navigate).toHaveBeenCalledOnceWith(['/'], { replaceUrl: true });
  });
});
