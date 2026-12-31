import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MetricsService } from '../metrics/metrics.service';
import { SiteService } from '../site/site.service';
import { AuthService } from './auth.service';
import { readLogin, saveLogin } from './login-storage';
import { clearLoginStorage, testToken } from './login-storage.testing';
import { useSites } from '../../utils/sites.testing';

describe('AuthService signing in with Google', () => {
  let auth: AuthService;

  beforeEach(() => {
    clearLoginStorage();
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
  afterEach(clearLoginStorage);

  const start = (returnUrl: string) => new URL(auth.startGoogleLogin(returnUrl)!).searchParams;

  it('gives Google a new random state each time, and not the return address', () => {
    const first = start('/run/7?attend=true');
    expect(first.get('state')).toMatch(/^[0-9a-f]{32}$/);
    expect(first.get('redirect_uri')).toBe(`${window.location.origin}/auth/google/callback`);
    expect(first.toString()).not.toContain('attend');
    expect(start('/run/7').get('state')).not.toBe(first.get('state'));
  });

  it('returns to where the sign-in started, once', () => {
    const state = start('/run/7?attend=true&option=2').get('state');
    expect(auth.finishGoogleLogin(state)).toBe('/run/7?attend=true&option=2');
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

describe('AuthService login', () => {
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let reload: jasmine.Spy;
  let url: string;

  beforeEach(() => {
    clearLoginStorage();
    url = '/run/7';
    router = jasmine.createSpyObj('Router', ['navigateByUrl']);
    Object.defineProperty(router, 'url', { get: () => url });
    metrics = jasmine.createSpyObj('MetricsService', ['identify', 'loginCompleted', 'reset', 'syncIdentity']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
      ],
    });
  });
  afterEach(clearLoginStorage);

  const open = (): AuthService => {
    const auth = TestBed.inject(AuthService);
    reload = spyOn(TestBed.inject(SiteService), 'reload');
    return auth;
  };
  /** What another tab or site does. */
  const logInElsewhere = (sub = '3', picture = '') => saveLogin({ token: testToken({ sub, jti: Math.random() }), provider: 'local', picture })!;
  const logOutElsewhere = clearLoginStorage;

  it('logs in and out', () => {
    const auth = open();
    expect(auth.isAuthenticated()).toBeFalse();
    const token = testToken();
    auth.handleGoogleAuthResponse(token, { id: 3, name: 'Zoe', email: 'zoe@example.com', avatar_url: 'https://p.example/z' });
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.getToken()).toBe(token);
    expect(auth.getProvider()).toBe('google');
    expect(auth.getUser()).toEqual({ sub: '3', db_id: 3, name: 'Zoe', email: 'zoe@example.com', picture: 'https://p.example/z' });
    expect(metrics.identify).toHaveBeenCalledOnceWith('3', { email: 'zoe@example.com', name: 'Zoe' });

    auth.logout('/run/7');
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.getToken()).toBeNull();
    expect(readLogin()).toBeNull();
    expect(metrics.reset).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/run/7');
  });

  it('logs out even if metrics fail', () => {
    logInElsewhere();
    const auth = open();
    metrics.reset.and.throwError('blocked');
    expect(() => auth.logout()).toThrow();
    expect([auth.isAuthenticated(), readLogin()]).toEqual([false, null]);
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/');
  });

  it('ignores the login on the server', () => {
    logInElsewhere();
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    const auth = open();
    expect([auth.isAuthenticated(), auth.getUser(), auth.getToken()]).toEqual([false, null, null]);
  });

  it('logs out when the token expires, unless another tab has logged in again', () => {
    jasmine.clock().install().mockDate();
    logInElsewhere();
    const auth = open();
    expect(auth.isAuthenticated()).toBeTrue();
    jasmine.clock().mockDate(new Date(Date.now() + 3601_000));
    const again = logInElsewhere();
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.getToken()).toBe(again.token);
    jasmine.clock().mockDate(new Date(Date.now() + 3601_000));
    expect(auth.isAuthenticated()).toBeFalse();
    expect(metrics.reset).toHaveBeenCalledTimes(1);
    jasmine.clock().uninstall();
  });

  it('changes the picture', () => {
    logInElsewhere();
    const auth = open();
    auth.setPicture('https://p.example/new');
    expect(auth.getUser()!.picture).toBe('https://p.example/new');
    expect(readLogin()!.user.picture).toBe('https://p.example/new');
  });

  it('does not log in again, or change another account, when a new picture arrives late', () => {
    logInElsewhere();
    const auth = open();
    logOutElsewhere();
    auth.setPicture('https://p.example/new');
    expect(readLogin()).toBeNull();
    logInElsewhere('4');
    auth.setPicture('https://p.example/new');
    expect(readLogin()!.user.picture).toBe('');
  });

  describe('when the browser blocks cookies', () => {
    useSites('run');
    const user = { id: 3, name: 'Zoe', email: 'zoe@example.com', avatar_url: '' };
    beforeEach(() => spyOnProperty(document, 'cookie', 'set').and.stub());

    it('stays logged in on this page until logging out', () => {
      const auth = open();
      auth.handleLocalAuthResponse(testToken(), user);
      auth.refresh();
      auth.setPicture('https://p.example/new');
      auth.refresh();
      expect([auth.isAuthenticated(), auth.loginUnsaved, auth.getUser()!.picture]).toEqual([true, true, 'https://p.example/new']);
      expect(reload).not.toHaveBeenCalled();
      expect(metrics.syncIdentity).not.toHaveBeenCalled();
      auth.logout();
      auth.refresh();
      expect([auth.isAuthenticated(), auth.loginUnsaved]).toEqual([false, false]);
    });

    it('keeps an old login, and notices when another tab logs out', () => {
      localStorage.setItem('id_token', testToken());
      const auth = open();
      auth.refresh();
      expect([auth.isAuthenticated(), auth.loginUnsaved]).toEqual([true, false]);
      expect(reload).not.toHaveBeenCalled();
      localStorage.removeItem('id_token');
      auth.refresh();
      expect(auth.isAuthenticated()).toBeFalse();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('returns to the main site, as the sport sites do not know about the login', () => {
      const auth = open();
      auth.handleLocalAuthResponse(testToken(), user);
      expect(auth.returnAddress('https://run.wivvus.com/run/7?attend=true&option=2')).toBe('https://wivvus.com/run/7?attend=true&option=2');
      expect(auth.returnAddress('https://cycle.wivvus.com/7')).toBe('https://wivvus.com/ride/7');
      expect(auth.returnAddress('https://padel.wivvus.com/7')).toBe('https://wivvus.com/padel/7');
      expect(auth.returnAddress('https://wivvus.com/run/7')).toBe('https://wivvus.com/run/7');
      expect(auth.returnAddress('/run/7')).toBe('/run/7');
    });
  });

  it('returns to a sport site when the login is stored', () => {
    logInElsewhere();
    expect(open().returnAddress('https://run.wivvus.com/run/7?attend=true')).toBe('https://run.wivvus.com/run/7?attend=true');
  });

  describe('changing elsewhere', () => {
    it('does nothing without a change', () => {
      logInElsewhere();
      const auth = open();
      auth.refresh();
      expect(reload).not.toHaveBeenCalled();
      expect(metrics.syncIdentity).not.toHaveBeenCalled();
    });

    it('notices a login', () => {
      const auth = open();
      const login = logInElsewhere();
      auth.refresh();
      expect(auth.getToken()).toBe(login.token);
      expect(metrics.syncIdentity).toHaveBeenCalledOnceWith(login.user);
      expect(reload).toHaveBeenCalledTimes(1);
      auth.refresh();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('notices a logout', () => {
      logInElsewhere();
      const auth = open();
      logOutElsewhere();
      auth.refresh();
      expect(auth.isAuthenticated()).toBeFalse();
      expect(metrics.syncIdentity).toHaveBeenCalledOnceWith(null);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('notices another account', () => {
      logInElsewhere();
      const auth = open();
      const login = logInElsewhere('4');
      auth.refresh();
      expect(auth.getUser()!.db_id).toBe(4);
      expect(metrics.syncIdentity).toHaveBeenCalledOnceWith(login.user);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('keeps the page for the same account', () => {
      logInElsewhere();
      const auth = open();
      const login = logInElsewhere('3', 'https://p.example/new');
      auth.refresh();
      expect(auth.getToken()).toBe(login.token);
      expect(auth.getUser()!.picture).toBe('https://p.example/new');
      expect(reload).not.toHaveBeenCalled();
    });

    for (const form of ['/run/create', '/ride/7/edit', '/run/7/review?x=1']) {
      it(`keeps what was typed on ${form}`, () => {
        logInElsewhere();
        const auth = open();
        url = form;
        logOutElsewhere();
        auth.refresh();
        expect(auth.isAuthenticated()).toBeFalse();
        expect(reload).not.toHaveBeenCalled();
      });
    }
  });
});
