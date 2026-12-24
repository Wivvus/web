import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readSharedCookie, writeSharedCookie } from '../../utils/shared-cookie';
import { CookieChoice, CookieChoiceService } from './cookie-choice.service';
import { clearCookieChoice } from './cookie-choice.testing';

describe('CookieChoiceService', () => {
  const KEY = 'cookie_choice';
  const DAY = 24 * 60 * 60;
  const YEAR = 365 * DAY;
  const released = Date.UTC(2026, 11, 24) / 1000;
  const today = released + 100 * DAY;
  let seen: CookieChoice[];

  beforeEach(() => {
    clearCookieChoice();
    seen = [];
    jasmine.clock().install().mockDate(new Date(today * 1000));
  });
  afterEach(() => {
    jasmine.clock().uninstall();
    clearCookieChoice();
  });

  const start = (): CookieChoiceService => {
    const service = TestBed.inject(CookieChoiceService);
    const own = seen; // services from earlier tests keep listening
    service.choice$.subscribe(choice => own.push(choice));
    return service;
  };
  /** What another tab or site does. */
  const chooseElsewhere = (choice: string, date = today, version = 1) =>
    writeSharedCookie(KEY, JSON.stringify({ version, choice, date }), YEAR);
  const cookie = () => JSON.parse(readSharedCookie(KEY)!);

  it('has no choice at first', () => {
    start();
    expect(seen).toEqual([null]);
    expect(readSharedCookie(KEY)).toBeNull();
  });

  for (const choice of ['accepted', 'rejected'] as const) {
    it(`remembers that the optional cookies were ${choice}`, () => {
      const set = spyOnProperty(document, 'cookie', 'set').and.callThrough();
      start().choose(choice);
      expect(cookie()).toEqual({ version: 1, choice, date: today });
      expect(set.calls.mostRecent().args[0]).toContain(`; Max-Age=${YEAR};`);
      expect(localStorage.getItem(KEY)).toBeNull();
      TestBed.resetTestingModule();
      start();
      expect(seen).toEqual([null, choice, choice]);
    });
  }

  it('reports the same choice only once', () => {
    const service = start();
    service.choose('accepted');
    service.choose('accepted');
    service.choose('rejected');
    expect(seen).toEqual([null, 'accepted', 'rejected']);
  });

  it('writes the cookie again when a page opens, but not for longer than a year after the choice', () => {
    chooseElsewhere('accepted', today - 300 * DAY);
    const set = spyOnProperty(document, 'cookie', 'set').and.callThrough();
    start();
    expect(seen).toEqual(['accepted']);
    expect(set.calls.mostRecent().args[0]).toContain(`; Max-Age=${65 * DAY};`);
    expect(cookie().date).toBe(today - 300 * DAY);
  });

  it('asks again after a year, also in a page that is still open', () => {
    chooseElsewhere('accepted');
    const service = start();
    jasmine.clock().mockDate(new Date((today + YEAR) * 1000));
    expect(service.readAgain()).toBeNull();
    expect(seen).toEqual(['accepted', null]);
  });

  for (const value of ['', 'null', '{"version":1', '"accepted"', '{"version":1,"choice":"maybe"}', '{"version":0,"choice":"accepted"}',
    '{"version":1,"choice":"accepted","date":"x"}', `{"version":1,"choice":"accepted","date":${today + 2 * DAY}}`]) {
    it(`takes ${value || 'an empty value'} as no choice`, () => {
      writeSharedCookie(KEY, value, 60);
      start();
      clearCookieChoice();
      localStorage.setItem(KEY, value);
      TestBed.resetTestingModule();
      start();
      expect(seen).toEqual([null, null]);
    });
  }

  describe('moving a choice from localStorage', () => {
    for (const choice of ['accepted', 'rejected']) {
      it(`keeps ${choice}, counting from when we first asked, and removes the old copy`, () => {
        localStorage.setItem(KEY, `{"version":1,"choice":"${choice}"}`);
        start();
        expect(seen).toEqual([choice as CookieChoice]);
        expect(cookie()).toEqual({ version: 1, choice, date: released });
        expect(localStorage.getItem(KEY)).toBeNull();
      });
    }

    it('does not replace a choice in the cookie', () => {
      localStorage.setItem(KEY, '{"version":1,"choice":"accepted"}');
      chooseElsewhere('rejected');
      start();
      expect(seen).toEqual(['rejected']);
      expect(cookie().choice).toBe('rejected');
      expect(localStorage.getItem(KEY)).toBeNull();
    });
  });

  describe('when the browser blocks cookies', () => {
    beforeEach(() => spyOnProperty(document, 'cookie', 'set').and.stub());

    it('remembers the choice in localStorage', () => {
      localStorage.setItem(KEY, '{"version":1,"choice":"accepted"}');
      const service = start();
      service.choose('rejected');
      expect(service.readAgain()).toBe('rejected');
      TestBed.resetTestingModule();
      start();
      expect(seen).toEqual(['accepted', 'rejected', 'rejected']);
    });

    it('follows a choice made in another tab, or cleared there', () => {
      start();
      localStorage.setItem(KEY, '{"version":1,"choice":"accepted"}');
      window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
      expect(seen).toEqual([null]);
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
      expect(seen).toEqual([null, 'accepted']);
      localStorage.removeItem(KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      expect(seen).toEqual([null, 'accepted', null]);
    });

    it('works without any storage, for as long as the page is open', () => {
      const spies = (['getItem', 'setItem', 'removeItem'] as const).map(method => spyOn(Storage.prototype, method).and.throwError('blocked'));
      const service = start();
      service.choose('rejected');
      window.dispatchEvent(new FocusEvent('focus'));
      expect(service.readAgain()).toBe('rejected');
      expect(seen).toEqual([null, 'rejected']);
      spies.forEach(spy => spy.and.callThrough());
    });

    it('does not go back to an older choice that cannot be replaced', () => {
      localStorage.setItem(KEY, '{"version":1,"choice":"accepted"}');
      const service = start();
      const spies = (['setItem', 'removeItem'] as const).map(method => spyOn(Storage.prototype, method).and.throwError('full'));
      service.choose('rejected');
      expect(service.readAgain()).toBe('rejected');
      expect(seen).toEqual(['accepted', 'rejected']);
      spies.forEach(spy => spy.and.callThrough());
    });
  });

  describe('changing on another tab or site', () => {
    for (const event of ['focus', 'pageshow', 'pagehide', 'visibilitychange']) {
      it(`is noticed on ${event}`, () => {
        start().choose('accepted');
        chooseElsewhere('rejected');
        expect(seen).toEqual([null, 'accepted']);
        const target = event === 'visibilitychange' ? document : window;
        target.dispatchEvent(new CustomEvent(event, { bubbles: true }));
        expect(seen).toEqual([null, 'accepted', 'rejected']);
      });
    }

    it('is noticed at once where the browser reports it', async () => {
      jasmine.clock().uninstall();
      const { cookieStore } = window as any;
      if (!cookieStore) return pending('this browser does not have it');
      start().choose('accepted');
      const changed = new Promise(resolve => cookieStore.addEventListener('change', resolve, { once: true }));
      writeSharedCookie(KEY, JSON.stringify({ version: 1, choice: 'rejected', date: Math.floor(Date.now() / 1000) }), 60);
      await changed;
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(seen).toEqual([null, 'accepted', 'rejected']);
    });

    it('is noticed when the cookie is deleted', () => {
      const service = start();
      service.choose('accepted');
      clearCookieChoice();
      expect(service.readAgain()).toBeNull();
      expect(seen).toEqual([null, 'accepted', null]);
    });
  });

  it('has no choice on the server', () => {
    chooseElsewhere('accepted');
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    expect(start().readAgain()).toBeNull();
    expect(seen).toEqual([null]);
  });
});
