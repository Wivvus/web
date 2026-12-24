import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CookieChoice, CookieChoiceService } from './cookie-choice.service';

describe('CookieChoiceService', () => {
  const KEY = 'cookie_choice';
  let seen: CookieChoice[];

  beforeEach(() => {
    localStorage.removeItem(KEY);
    seen = [];
  });

  afterEach(() => localStorage.removeItem(KEY));

  const start = (): CookieChoiceService => {
    const service = TestBed.inject(CookieChoiceService);
    const own = seen; // services from earlier tests keep listening
    service.choice$.subscribe(choice => own.push(choice));
    return service;
  };

  it('has no choice at first', () => {
    start();
    expect(seen).toEqual([null]);
  });

  for (const choice of ['accepted', 'rejected'] as const) {
    it(`remembers that the optional cookies were ${choice}`, () => {
      start().choose(choice);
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

  for (const value of ['', 'null', '{"version":1', '"accepted"', '{"version":1,"choice":"maybe"}', '{"version":0,"choice":"accepted"}']) {
    it(`takes ${value || 'an empty value'} as no choice`, () => {
      localStorage.setItem(KEY, value);
      start();
      expect(seen).toEqual([null]);
    });
  }

  it('works without storage, for as long as the page is open', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    start().choose('rejected');
    expect(seen).toEqual([null, 'rejected']);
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

  it('reads the choice again when the browser restores the page with Back', () => {
    start().choose('accepted');
    localStorage.setItem(KEY, '{"version":1,"choice":"rejected"}');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    expect(seen).toEqual([null, 'accepted']);
    let first: CookieChoice | undefined;
    const other = () => first = seen[seen.length - 1];
    window.addEventListener('pageshow', other);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    window.removeEventListener('pageshow', other);
    expect(first).toBe('rejected');
  });

  it('has no choice on the server', () => {
    localStorage.setItem(KEY, '{"version":1,"choice":"accepted"}');
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    start();
    expect(seen).toEqual([null]);
  });
});
