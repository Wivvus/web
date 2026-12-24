import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { useSites, visit } from '../../utils/sites.testing';
import { SiteService } from './site.service';

describe('SiteService', () => {
  useSites('run');
  let router: jasmine.SpyObj<Router>;
  let location: jasmine.SpyObj<Location>;

  beforeEach(() => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl']);
    location = jasmine.createSpyObj('Location', ['assign', 'replace', 'reload']);
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: router }] });
  });

  const start = (host: string): SiteService => {
    visit(host);
    // Only the service gets this document.
    return TestBed.runInInjectionContext(() => {
      const document = TestBed.inject(DOCUMENT);
      const site = TestBed.inject(SiteService);
      (site as any).document = Object.create(document, { location: { value: location } });
      return site;
    });
  };

  for (const [host, sport, url] of [
    ['wivvus.com', null, 'https://wivvus.com'],
    ['run.wivvus.com', 'run', 'https://run.wivvus.com'],
    ['cycle.wivvus.com', null, 'https://wivvus.com'],
    ['evil.example', null, 'https://wivvus.com'],
  ] as const) {
    it(`is the ${sport ?? 'main'} site on ${host}, when only the runs site is on`, () => {
      const site = start(host);
      expect(site.sport).toBe(sport);
      expect(site.url).toBe(url);
    });
  }

  it('opens pages of this site in the app, and others by leaving it', () => {
    const site = start('run.wivvus.com');
    site.open('/7?x=1');
    site.open('https://run.wivvus.com/run/7');
    expect(router.navigateByUrl.calls.allArgs()).toEqual([['/7?x=1', { replaceUrl: true }], ['/run/7', { replaceUrl: true }]]);
    expect(location.replace).not.toHaveBeenCalled();
    site.open('https://wivvus.com/run/7');
    expect(location.replace).toHaveBeenCalledOnceWith('https://wivvus.com/run/7');
    site.leave('https://wivvus.com/account');
    expect(location.assign).toHaveBeenCalledOnceWith('https://wivvus.com/account');
  });

  it('sends a temporary redirect from the server', () => {
    const response = jasmine.createSpyObj('Response', ['redirect']);
    TestBed.overrideProvider(SSR_RESPONSE, { useValue: response });
    start('run.wivvus.com').leave('https://wivvus.com/login', { replace: true });
    expect(response.redirect).toHaveBeenCalledOnceWith(302, 'https://wivvus.com/login');
    expect(location.replace).not.toHaveBeenCalled();
  });
});
