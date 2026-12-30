import { mainUrlFor, shareUrl, siteUrlFor, sportOfHost } from './sites';
import { useSites } from './sites.testing';

describe('Sites', () => {
  describe('with the sport sites off', () => {
    useSites();

    it('knows a sport site by its exact hostname, on or off', () => {
      expect(sportOfHost('run.wivvus.com')).toBe('run');
      expect(sportOfHost('cycle.wivvus.com')).toBe('ride');
      expect(sportOfHost('RUN.Wivvus.com')).toBe('run');
      for (const other of [
        'wivvus.com', 'www.wivvus.com', 'ride.wivvus.com', 'localhost', '', undefined, 'evil.example', 'run.wivvus.com.evil.example',
        'evilrun.wivvus.com', 'run-wivvus.com', 'run.wivvus.com.', 'a.run.wivvus.com', 'run.wivvus.com:443', ' run.wivvus.com', 'constructor',
      ]) {
        expect(sportOfHost(other)).withContext(String(other)).toBeNull();
      }
    });

    it('shares runs with their short link and rides on the main site', () => {
      expect(shareUrl('run', 7)).toBe('https://run.wivvus.com/7');
      expect(shareUrl('ride', 7)).toBe('https://wivvus.com/ride/7');
      expect(siteUrlFor('run')).toBe('https://wivvus.com');
      expect(siteUrlFor('ride')).toBe('https://wivvus.com');
    });

    it('has no site for padel, so uses the main one', () => {
      expect(sportOfHost('padel.wivvus.com')).toBeNull();
      expect(siteUrlFor('padel')).toBe('https://wivvus.com');
      expect(shareUrl('padel', 7)).toBe('https://wivvus.com/padel/7');
    });

    for (const [path, run, ride] of [
      ['/7', '/run/7', '/ride/7'],
      ['/7/', '/run/7', '/ride/7'],
      ['/7?attend=true&x=a%20b', '/run/7?attend=true&x=a%20b', '/ride/7?attend=true&x=a%20b'],
      ['/7?attend=true&option=2', '/run/7?attend=true&option=2', '/ride/7?attend=true&option=2'],
      ['/', '/?sport=run', '/?sport=ride'],
      ['/?utm=x', '/?sport=run&utm=x', '/?sport=ride&utm=x'],
      ['/run/7', '/run/7', '/run/7'],
      ['/ride/create', '/ride/create', '/ride/create'],
      ['/login?returnUrl=%2Frun%2F7', '/login?returnUrl=%2Frun%2F7', '/login?returnUrl=%2Frun%2F7'],
      ['/robots.txt', '/robots.txt', '/robots.txt'],
      ['/7a', '/7a', '/7a'],
      ['//evil.example/7', '//evil.example/7', '//evil.example/7'],
      ['http://evil.example/7', '/', '/'],
      ['@evil.example', '/', '/'],
      ['.evil.example', '/', '/'],
    ]) {
      it(`sends ${path} to the main site`, () => {
        expect(mainUrlFor('run', path)).toBe(`https://wivvus.com${run}`);
        expect(mainUrlFor('ride', path)).toBe(`https://wivvus.com${ride}`);
      });
    }
  });

  describe('with one sport site on', () => {
    useSites('ride');

    it('uses that site only', () => {
      expect(shareUrl('ride', 7)).toBe('https://cycle.wivvus.com/7');
      expect(siteUrlFor('ride')).toBe('https://cycle.wivvus.com');
      expect(siteUrlFor('run')).toBe('https://wivvus.com');
    });
  });
});
