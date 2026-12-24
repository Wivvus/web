import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MetricsService } from '../metrics/metrics.service';
import { AuthService } from './auth.service';

describe('AuthService signing in with Google', () => {
  let auth: AuthService;

  beforeEach(() => {
    localStorage.removeItem('google_login');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: {} },
        { provide: MetricsService, useValue: {} },
      ],
    });
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => localStorage.removeItem('google_login'));

  const start = (returnUrl: string) => new URL(auth.startGoogleLogin(returnUrl)!).searchParams;

  it('gives Google a new random state each time, and not the return address', () => {
    const first = start('/run/7?attend=true');
    expect(first.get('state')).toMatch(/^[0-9a-f]{32}$/);
    expect(first.get('redirect_uri')).toBe(`${window.location.origin}/auth/google/callback`);
    expect(first.toString()).not.toContain('attend');
    expect(start('/run/7').get('state')).not.toBe(first.get('state'));
  });

  it('returns to where the sign-in started, once', () => {
    const state = start('/run/7?attend=true').get('state');
    expect(auth.finishGoogleLogin(state)).toBe('/run/7?attend=true');
    expect(auth.finishGoogleLogin(state)).toBeNull();
  });

  it('does not start if the browser does not store the state', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    expect(auth.startGoogleLogin('/run/7')).toBeNull();
  });

  it('refuses a sign-in that this browser did not start', () => {
    for (const state of [null, '', 'undefined', 'x']) expect(auth.finishGoogleLogin(state)).toBeNull();
    const state = start('/run/7').get('state');
    for (const other of [null, '', 'undefined', 'x']) expect(auth.finishGoogleLogin(other)).toBeNull();
    expect(auth.finishGoogleLogin(state)).toBe('/run/7');
  });

  it('forgets a sign-in when another one starts', () => {
    const abandoned = start('/run/7?attend=true').get('state');
    const state = start('/').get('state');
    expect(auth.finishGoogleLogin(abandoned)).toBeNull();
    expect(auth.finishGoogleLogin(state)).toBe('/');
  });

  it('only returns to safe addresses, and copes with anything in the storage', () => {
    expect(auth.finishGoogleLogin(start('//evil.example').get('state'))).toBe('/');
    for (const value of ['{', 'null', '7', '"x"', '{}', '{"state":null}']) {
      localStorage.setItem('google_login', value);
      expect(auth.finishGoogleLogin('x')).withContext(value).toBeNull();
      expect(auth.finishGoogleLogin(null)).withContext(value).toBeNull();
    }
  });
});
