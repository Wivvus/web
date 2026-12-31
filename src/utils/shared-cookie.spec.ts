import { readSharedCookie, removeSharedCookie, sharedCookie, writeSharedCookie } from './shared-cookie';
import { useSites } from './sites.testing';

describe('Shared cookies', () => {
  afterEach(() => { document.cookie = 'test=; Path=/; Max-Age=0'; });

  it('keep any text', () => {
    for (const value of ['{"a":"b; c, d=e"}', 'Zoë 🏃', '']) {
      writeSharedCookie('test', value, 60);
      expect(readSharedCookie('test')).toBe(value);
    }
    removeSharedCookie('test');
    expect(readSharedCookie('test')).toBeNull();
  });

  it('are ignored when damaged', () => {
    document.cookie = 'test=%E0%A4%A; Path=/';
    expect(readSharedCookie('test')).toBeNull();
  });

  describe('on our sites', () => {
    useSites();

    for (const hostname of ['wivvus.com', 'run.wivvus.com', 'cycle.wivvus.com', 'padel.wivvus.com']) {
      it(`are shared when set on ${hostname}`, () => {
        expect(sharedCookie('test', 'v', 60, { protocol: 'https:', hostname }))
          .toBe('__Secure-test=v; Path=/; Max-Age=60; SameSite=Lax; Domain=wivvus.com; Secure');
      });
    }

    it('are only for the host itself elsewhere', () => {
      expect(sharedCookie('test', 'v', 60, { protocol: 'http:', hostname: 'localhost' })).toBe('test=v; Path=/; Max-Age=60; SameSite=Lax');
      expect(sharedCookie('test', 'v', 60, { protocol: 'https:', hostname: 'wivvus-web.example.app' })).toBe('__Secure-test=v; Path=/; Max-Age=60; SameSite=Lax; Secure');
      expect(sharedCookie('test', 'v', 60, { protocol: 'https:', hostname: 'wivvus.com.evil.example' })).not.toContain('Domain');
    });
  });
});
