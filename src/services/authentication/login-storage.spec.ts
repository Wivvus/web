import { useSites } from '../../utils/sites.testing';
import { currentLogin, loadLogin, loginCookie, now, readLogin, removeLogin, saveLogin } from './login-storage';
import { clearLoginStorage, testToken } from './login-storage.testing';

describe('Login storage', () => {
  beforeEach(clearLoginStorage);
  afterEach(clearLoginStorage);

  const setCookie = (value: string) => { document.cookie = `wivvus_login=${value}; Path=/`; };
  const cookieValue = () => document.cookie.split('; ').find(cookie => cookie.startsWith('wivvus_login='))?.slice('wivvus_login='.length);
  const storeOldLogin = (token: string, user: string | null, provider: string | null = 'local'): void => {
    localStorage.setItem('id_token', token);
    if (user !== null) localStorage.setItem('user_info', user);
    if (provider !== null) localStorage.setItem('auth_provider', provider);
  };
  const oldKeys = () => ['id_token', 'user_info', 'auth_provider'].filter(key => localStorage.getItem(key) !== null);

  it('keeps the token, provider and picture, and takes the rest from the token', () => {
    const token = testToken({ sub: '3', name: 'Zoë "Z"; Ñu 🏃', email: 'zoe@example.com' });
    const picture = 'https://pictures.example/a b?x=1;y="2"&ñ=🚲';
    const login = saveLogin({ token, provider: 'google', picture });
    expect(login).toEqual({
      token, provider: 'google', expires: jasmine.any(Number), savedIn: 'cookie',
      user: { sub: '3', db_id: 3, name: 'Zoë "Z"; Ñu 🏃', email: 'zoe@example.com', picture },
    } as any);
    expect(readLogin()).toEqual(login);
    expect(Object.keys(JSON.parse(decodeURIComponent(cookieValue()!)))).toEqual(['token', 'provider', 'picture']);
    expect(cookieValue()).toMatch(/^[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/);
  });

  it('fits in a cookie with the longest name, email and picture', () => {
    // The API allows names of 100 characters.
    const token = testToken({ name: '🏃'.repeat(100), email: `${'e'.repeat(242)}@example.com` });
    expect(saveLogin({ token, provider: 'google', picture: `https://pictures.example/${'p'.repeat(1000)}` })!.user.picture).not.toBe('');
    expect(cookieValue()!.length).toBeLessThan(3000);
    const login = saveLogin({ token, provider: 'google', picture: `https://pictures.example/${'🚲'.repeat(5000)}` });
    expect(login!.token).toBe(token);
    expect(login!.user.picture).toBe('');
    expect(cookieValue()!.length).toBeLessThan(3000);
  });

  it('removes the login', () => {
    saveLogin({ token: testToken(), provider: 'local', picture: '' });
    storeOldLogin(testToken(), '{}');
    removeLogin();
    expect(cookieValue()).toBeUndefined();
    expect(oldKeys()).toEqual([]);
    expect(loadLogin()).toBeNull();
  });

  describe('the cookie', () => {
    useSites();

    for (const hostname of ['wivvus.com', 'run.wivvus.com', 'cycle.wivvus.com']) {
      it(`is shared by our sites when set on ${hostname}`, () => {
        expect(loginCookie('v', 60, { protocol: 'https:', hostname }))
          .toBe('__Secure-wivvus_login=v; Path=/; Max-Age=60; SameSite=Lax; Domain=wivvus.com; Secure');
      });
    }

    it('is only for the host itself elsewhere', () => {
      expect(loginCookie('v', 60, { protocol: 'http:', hostname: 'localhost' })).toBe('wivvus_login=v; Path=/; Max-Age=60; SameSite=Lax');
      expect(loginCookie('v', 60, { protocol: 'https:', hostname: 'wivvus-web.example.app' })).toBe('__Secure-wivvus_login=v; Path=/; Max-Age=60; SameSite=Lax; Secure');
      expect(loginCookie('v', 60, { protocol: 'https:', hostname: 'wivvus.com.evil.example' })).not.toContain('Domain');
    });
  });

  it('lives as long as the token', () => {
    const set = spyOnProperty(document, 'cookie', 'set').and.callThrough();
    saveLogin({ token: testToken({ exp: now() + 500 }), provider: 'local', picture: '' });
    expect(set.calls.mostRecent().args[0]).toMatch(/; Max-Age=(500|499);/);
  });

  const valid = () => encodeURIComponent(JSON.stringify({ token: testToken(), provider: 'local', picture: '' }));
  for (const [name, value] of [
    ['is empty', () => ''],
    ['is cut short', () => valid().slice(0, 80)],
    ['has broken escapes', () => '%E0%A4%A'],
    ['is not JSON', () => 'hello'],
    ['is null', () => 'null'],
    ['is a number', () => '7'],
    ['is a list', () => '[]'],
    ['has no token', () => '{}'],
    ['has a token that is not text', () => encodeURIComponent('{"token":{"a":1}}')],
    ['has a token with too few parts', () => encodeURIComponent('{"token":"a.b"}')],
    ['has a token that is not base64', () => encodeURIComponent('{"token":"a.b.c"}')],
    ['has a token with a line break', () => encodeURIComponent(JSON.stringify({ token: testToken() + '\nX: y' }))],
    ['has a token without claims', () => encodeURIComponent('{"token":"bnVsbA.bnVsbA.x"}')],
    ['has no user', () => encodeURIComponent(JSON.stringify({ token: testToken({ sub: undefined }) }))],
    ['has a user that is not a number', () => encodeURIComponent(JSON.stringify({ token: testToken({ sub: 'x' }) }))],
    ['never expires', () => encodeURIComponent(JSON.stringify({ token: testToken({ exp: undefined }) }))],
    ['has expired', () => encodeURIComponent(JSON.stringify({ token: testToken({ exp: now() - 1 }) }))],
  ] as [string, () => string][]) {
    it(`means logged out if it ${name}`, () => {
      setCookie(value());
      expect(readLogin()).toBeNull();
      expect(loadLogin()).toBeNull();
    });
  }

  it('copes with details of the wrong type', () => {
    setCookie(encodeURIComponent(JSON.stringify({ token: testToken({ name: 7, email: null }), provider: [], picture: { a: 1 } })));
    expect(readLogin()).toEqual(jasmine.objectContaining({ provider: 'google', user: { sub: '3', db_id: 3, name: '', email: '', picture: '' } }) as any);
  });

  describe('moving a login from localStorage', () => {
    it('keeps the person logged in and removes the old copy', () => {
      const token = testToken();
      storeOldLogin(token, JSON.stringify({ email: 'zoe@example.com', name: 'Zoe', picture: 'https://p.example/z', sub: '3', db_id: 3 }), 'google');
      expect(loadLogin()).toEqual(jasmine.objectContaining({ token, provider: 'google' }) as any);
      expect(readLogin()!.user.picture).toBe('https://p.example/z');
      expect(oldKeys()).toEqual([]);
    });

    for (const user of [null, 'null', '{}', '', '{"picture":', '{"picture":7}']) {
      it(`works with user info ${user}`, () => {
        storeOldLogin(testToken(), user, null);
        const login = loadLogin()!;
        expect([login.user.name, login.user.picture, login.savedIn]).toEqual(['Zoe', '', 'cookie']);
        expect(loadLogin()!.provider).toBe('google');
      });
    }

    it('does not replace a newer login', () => {
      saveLogin({ token: testToken({ sub: '4' }), provider: 'local', picture: '' });
      storeOldLogin(testToken(), '{}');
      expect(loadLogin()!.user.db_id).toBe(4);
      expect(oldKeys()).toEqual([]);
    });

    it('removes an expired one', () => {
      storeOldLogin(testToken({ exp: now() - 1 }), '{}');
      expect(loadLogin()).toBeNull();
      expect(oldKeys()).toEqual([]);
    });

  });

  describe('when the browser blocks cookies', () => {
    beforeEach(() => spyOnProperty(document, 'cookie', 'set').and.stub());

    it('keeps using an old login where it is, until it is removed', () => {
      const token = testToken();
      storeOldLogin(token, '{"picture":"https://p.example/z"}');
      const login = loadLogin()!;
      expect(login).toEqual(jasmine.objectContaining({ token, provider: 'local', savedIn: 'localStorage' }) as any);
      expect(oldKeys().length).toBe(3);
      expect(currentLogin(login)).toEqual(login);
      removeLogin();
      expect(currentLogin(login)).toBeNull();
      expect(loadLogin()).toBeNull();
    });

    it('returns a new login that is only known to the page', () => {
      const login = saveLogin({ token: testToken(), provider: 'local', picture: '' })!;
      expect(login.savedIn).toBeNull();
      expect(currentLogin(login)).toBe(login);
      expect(currentLogin({ ...login, expires: now() })).toBeNull();
      expect(loadLogin()).toBeNull();
    });

    it('does not let another account come back after a new login', () => {
      storeOldLogin(testToken({ sub: '4' }), '{}');
      expect(saveLogin({ token: testToken(), provider: 'local', picture: '' })!.user.db_id).toBe(3);
      expect(oldKeys()).toEqual([]);
    });
  });

  it('replaces the cookie of another account even if the new one cannot be stored', () => {
    saveLogin({ token: testToken({ sub: '4' }), provider: 'local', picture: '' });
    const login = saveLogin({ token: testToken({ name: 'x'.repeat(5000) }), provider: 'local', picture: '' })!;
    expect([login.user.db_id, login.savedIn]).toEqual([3, null]);
    expect(currentLogin(login)).toBe(login);
    expect(readLogin()).toBeNull();
  });

  it('works when the browser blocks all storage', () => {
    spyOnProperty(document, 'cookie', 'set').and.stub();
    const spies = (['getItem', 'removeItem'] as const).map(method => spyOn(Storage.prototype, method).and.throwError('blocked'));
    expect(loadLogin()).toBeNull();
    expect(saveLogin({ token: testToken(), provider: 'local', picture: '' })!.savedIn).toBeNull();
    expect(() => removeLogin()).not.toThrow();
    spies.forEach(spy => spy.and.callThrough());
  });
});
