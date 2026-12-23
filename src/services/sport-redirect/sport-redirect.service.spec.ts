import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';
import { SportRedirectService } from './sport-redirect.service';

describe('SportRedirectService', () => {
  let router: jasmine.SpyObj<Router>;
  const wrongSport = (sport: string) => ({ status: 404, error: { error: 'event not found', sport } });

  beforeEach(() => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl'], { url: '/run/7?attend=true' });
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: router }] });
  });

  it('replaces the page in the browser, keeping query parameters', () => {
    expect(TestBed.inject(SportRedirectService).redirect(wrongSport('ride'))).toBeTrue();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/ride/7?attend=true', { replaceUrl: true });
  });

  it('sends an HTTP redirect from the server', () => {
    const response = jasmine.createSpyObj('Response', ['redirect']);
    TestBed.overrideProvider(SSR_RESPONSE, { useValue: response });
    expect(TestBed.inject(SportRedirectService).redirect(wrongSport('ride'))).toBeTrue();
    expect(response.redirect).toHaveBeenCalledOnceWith(301, '/ride/7?attend=true');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('leaves other errors alone', () => {
    const service = TestBed.inject(SportRedirectService);
    for (const err of [{ status: 404, error: { error: 'event not found' } }, { status: 0, error: null }, wrongSport('swim'), undefined]) {
      expect(service.redirect(err)).toBeFalse();
    }
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
