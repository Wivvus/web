import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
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
  const open = (loggedIn: boolean) => {
    const auth = Object.assign(jasmine.createSpyObj('AuthService', { isAuthenticated: loggedIn }), { redirectAfterLogin: '/' });
    const router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/run/7?attend=true' }) } } },
        { provide: AuthService, useValue: auth },
        { provide: MetricsService, useValue: {} },
      ],
    });
    TestBed.createComponent(LoginComponent).detectChanges();
    return { auth, router };
  };

  it('is kept for the login', () => {
    const { auth, router } = open(false);
    expect(auth.redirectAfterLogin).toBe('/run/7?attend=true');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('is not kept for a later login when already logged in', () => {
    const { auth, router } = open(true);
    expect(auth.redirectAfterLogin).toBe('/');
    expect(router.navigate).toHaveBeenCalledOnceWith(['/'], { replaceUrl: true });
  });
});
