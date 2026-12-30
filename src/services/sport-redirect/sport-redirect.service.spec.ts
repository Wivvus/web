import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { SiteSport } from '../../utils/sites';
import { useSites, visit } from '../../utils/sites.testing';
import { SiteService } from '../site/site.service';
import { SportRedirectService } from './sport-redirect.service';

describe('SportRedirectService', () => {
  let router: jasmine.SpyObj<Router>;
  const wrongSport = (sport: string) => ({ status: 404, error: { error: 'event not found', sport } });

  beforeEach(() => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl'], { url: '/run/7?attend=true&option=2' });
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: router }] });
  });

  it('replaces the page in the browser, keeping query parameters', () => {
    expect(TestBed.inject(SportRedirectService).redirect(wrongSport('ride'))).toBeTrue();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/ride/7?attend=true&option=2', { replaceUrl: true });
  });

  it('sends an HTTP redirect from the server', () => {
    const response = jasmine.createSpyObj('Response', ['redirect']);
    TestBed.overrideProvider(SSR_RESPONSE, { useValue: response });
    expect(TestBed.inject(SportRedirectService).redirect(wrongSport('ride'))).toBeTrue();
    expect(response.redirect).toHaveBeenCalledOnceWith(301, '/ride/7?attend=true&option=2');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('leaves other errors alone', () => {
    const service = TestBed.inject(SportRedirectService);
    for (const err of [{ status: 404, error: { error: 'event not found' } }, { status: 0, error: null }, wrongSport('swim'), undefined]) {
      expect(service.redirect(err)).toBeFalse();
    }
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  for (const [name, on, target] of [['the other site', ['run', 'ride'], 'https://cycle.wivvus.com'], ['the main site if the other one is off', ['run'], 'https://wivvus.com']] as [string, SiteSport[], string][]) {
    describe(`on a sport site, goes to ${name}`, () => {
      useSites(...on);
      for (const [url, path] of [['/7?attend=true&option=2', '/ride/7?attend=true&option=2'], ['/run/7', '/ride/7'], ['/run/7/review', '/ride/7/review']]) {
        it(`from ${url}`, () => {
          TestBed.overrideProvider(Router, { useValue: { url } });
          visit('run.wivvus.com');
          const leave = spyOn(TestBed.inject(SiteService), 'leave');
          expect(TestBed.inject(SportRedirectService).redirect(wrongSport('ride'))).toBeTrue();
          expect(leave).toHaveBeenCalledOnceWith(target + path, { replace: true });
        });
      }
    });
  }
});
