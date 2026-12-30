import { NgZone, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import posthog from 'posthog-js';
import { environment } from '../../environments/environment.development';
import { CookieChoice, CookieChoiceService } from '../cookie-choice/cookie-choice.service';
import { MetricsService } from './metrics.service';
import { removePostHogStorage } from './posthog-storage';

describe('MetricsService', () => {
  const key = environment.posthogKey;
  const user = { sub: '1', db_id: 1, email: 'ana@example.test', name: 'Ana', picture: '' };
  let calls: { method: string, inZone: boolean }[];
  let instances: any[];
  let distinctId: string;
  let userState: string;
  let init: jasmine.Spy;
  let choice: CookieChoice;

  /** Like PostHog, an instance does nothing unless it's loaded. */
  function fakeInstance(): any {
    const instance: any = { __loaded: true, get_distinct_id: () => distinctId, get_property: () => userState };
    for (const method of ['set_config', 'identify', 'capture', 'reset']) {
      instance[method] = jasmine.createSpy(method).and.callFake(() => {
        if (instance.__loaded) calls.push({ method, inZone: NgZone.isInAngularZone() });
      });
    }
    instances.push(instance);
    return instance;
  }

  beforeEach(() => {
    calls = [];
    instances = [];
    distinctId = 'random';
    userState = 'anonymous';
    init = spyOn(posthog, 'init').and.callFake(() => {
      calls.push({ method: 'init', inZone: NgZone.isInAngularZone() });
      return fakeInstance();
    });
    environment.posthogKey = 'test-key';
    choice = 'accepted';
    TestBed.configureTestingModule({ providers: [{ provide: CookieChoiceService, useValue: { readAgain: () => choice } }] });
  });

  afterEach(() => { environment.posthogKey = key; });

  const names = () => calls.map(call => call.method);

  function useEverything(consent = true): void {
    const metrics = TestBed.inject(MetricsService);
    TestBed.inject(NgZone).run(() => {
      expect(NgZone.isInAngularZone()).toBeTrue();
      if (consent) metrics.consentGiven(null);
      metrics.identify('1', {});
      metrics.reset();
      metrics.eventViewed(7, 'Sunday loop', 'ride');
    });
  }

  it('calls PostHog outside the Angular zone, so that its timers do not keep the app unstable', () => {
    useEverything();
    expect(calls).toEqual(['init', 'identify', 'reset', 'capture'].map(method => ({ method, inZone: false })));
    expect(instances[0].capture).toHaveBeenCalledOnceWith('event_viewed', { event_id: 7, event_name: 'Sunday loop', sport: 'ride' });
  });

  it('reports the sport that filters were used on', () => {
    const metrics = TestBed.inject(MetricsService);
    metrics.consentGiven(null);
    metrics.filterUsed({ rideType: 'road' }, 'ride');
    expect(instances[0].capture).toHaveBeenCalledOnceWith('filter_used', { filters: { rideType: 'road' }, sport: 'ride' });
    metrics.filterUsed({ level: 'advanced' }, 'padel');
    expect(instances[0].capture.calls.mostRecent().args).toEqual(['filter_used', { filters: { level: 'advanced' }, sport: 'padel' }]);
  });

  it('does nothing on the server', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    useEverything();
    TestBed.inject(MetricsService).consentMissing(true);
    expect(calls).toEqual([]);
  });

  it('leaves parameters out of every address, such as on the set-password and Google sign-in pages', () => {
    TestBed.inject(MetricsService).consentGiven(null);
    const config = init.calls.mostRecent().args[1];
    for (const path of ['/set-password', '/auth/google/callback']) {
      const address = `https://wivvus.com${path}?token=secret&code=secret&state=secret`;
      const sent = config.before_send({
        uuid: '1', event: '$pageview',
        properties: { path: `${path}?token=secret`, $current_url: address, $referrer: address },
        $set_once: { $initial_current_url: address }
      });
      expect(JSON.stringify(sent)).not.toContain('secret');
      expect(sent.properties.path).toBe(path);
      expect(sent.properties.$current_url).toBe(`https://wivvus.com${path}`);
    }
    expect(config.advanced_disable_feature_flags).toBeTrue();
    expect(config.session_recording.compress_events).toBeFalse();
  });

  it('leaves nothing of the parameters in an address that PostHog has masked', () => {
    TestBed.inject(MetricsService).consentGiven(null);
    const config = init.calls.mostRecent().args[1];
    const before: any[] = [];
    const after: any[] = [];
    const page = location.href;
    history.replaceState(history.state, '', '/set-password?token=secret&reset=secret&code=secret#x=secret');
    init.and.callThrough();
    const instance = posthog.init('test-key', {
      ...config,
      api_host: 'http://localhost:9',
      persistence: 'memory',
      autocapture: false,
      capture_pageleave: false,
      opt_out_useragent_filter: true, // it ignores automated browsers otherwise
      before_send: (event: any) => {
        before.push(JSON.parse(JSON.stringify(event)));
        after.push(config.before_send(event));
        return null; // so nothing is sent
      },
    }, 'masking-test');
    try {
      instance.identify('1', {});
      instance.capture('test');
    } finally {
      (instance as any).__loaded = false;
      history.replaceState(history.state, '', page);
    }
    const address = `${location.origin}/set-password`;
    expect(before.map(event => event.event)).toEqual(['$identify', 'test']);
    expect(before[1].properties.$current_url).toBe(`${address}?token=<masked>&reset=secret&code=<masked>#x=secret`);
    expect(after[0].$set_once.$initial_current_url).toBe(address);
    for (const { properties } of after) {
      expect(properties.$current_url).toBe(address);
      expect(properties.$session_entry_url).toBe(address);
    }
    expect(JSON.stringify(after)).not.toMatch(/secret|masked/);
  });

  it('drops an event that it cannot clean, instead of failing or sending it as it is', () => {
    TestBed.inject(MetricsService).consentGiven(null);
    const config = init.calls.mostRecent().args[1];
    const event: any = { event: 'test', properties: {} };
    event.properties.self = event;
    expect(config.before_send(event)).toBeNull();
  });

  it('stops PostHog if consent turns out to be withdrawn, and for good once we stop it', () => {
    const service = TestBed.inject(MetricsService);
    service.consentGiven(null);
    const instance = init.calls.mostRecent().returnValue;
    expect(instance.__loaded).toBeTrue();
    for (choice of ['rejected', null] as const) expect(instance.__loaded).toBeFalse();
    choice = 'accepted';
    service.consentMissing(true);
    expect(instance.__loaded).toBeFalse();
  });

  it('does nothing without consent', () => {
    useEverything(false);
    TestBed.inject(MetricsService).consentMissing(true);
    useEverything(false);
    expect(calls).toEqual([]);
  });

  it('does nothing without a key', () => {
    environment.posthogKey = '';
    useEverything();
    expect(calls).toEqual([]);
  });

  it('collects only what the cookie page lists, whatever the settings of the PostHog project', () => {
    TestBed.inject(MetricsService).consentGiven(null);
    expect(init.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({
      autocapture: true,
      advanced_disable_flags: true,
      disable_external_dependency_loading: true,
      disable_session_recording: true,
      disable_surveys: true,
      disable_product_tours: true,
      disable_conversations: true,
      disable_web_experiments: true,
      opt_in_site_apps: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      logs: { captureConsoleLogs: false },
      enable_recording_console_log: false,
      mask_personal_data_properties: true,
      custom_personal_data_properties: ['token', 'code', 'state'],
    }));
  });

  describe('catching up with who is logged in', () => {
    for (const [name, state, id, now, expected] of [
      ['a login', 'anonymous', 'random', user, ['identify']],
      ['a logout', 'identified', '1', null, ['reset']],
      ['another account', 'identified', '4', user, ['reset', 'identify']],
      ['no change', 'identified', '1', user, []],
      ['nobody logged in', 'anonymous', 'random', null, []],
    ] as const) {
      it(`notices ${name}, when it starts and later`, () => {
        userState = state;
        distinctId = id;
        const metrics = TestBed.inject(MetricsService);
        metrics.consentGiven(now);
        expect(names()).toEqual(['init', ...expected]);
        if (now && expected.length) expect(instances[0].identify).toHaveBeenCalledOnceWith('1', { email: 'ana@example.test', name: 'Ana' });
        metrics.syncIdentity(now);
        expect(names()).toEqual(['init', ...expected, ...expected]);

        metrics.consentMissing(true);
        calls = [];
        metrics.syncIdentity(now);
        expect(calls).toEqual([]);
      });
    }
  });

  it('stops the instance for good when consent is withdrawn, and starts another when it is given again', () => {
    const metrics = TestBed.inject(MetricsService);
    metrics.consentGiven(null);
    metrics.consentGiven(null);
    metrics.consentMissing(true);
    expect(names()).toEqual(['init', 'set_config']);
    expect(instances[0].set_config).toHaveBeenCalledOnceWith({ disable_persistence: true });
    // PostHog's own listeners and timers check this before they capture or send.
    expect(instances[0].__loaded).toBeFalse();
    useEverything(false);
    expect(names()).toEqual(['init', 'set_config']);

    metrics.consentGiven(null);
    metrics.pageViewed('/cookies');
    expect(init.calls.allArgs().map(args => args[2])).toEqual(['consent-1', 'consent-2']);
    expect(instances[0].__loaded).toBeFalse();
    expect(instances[0].capture).not.toHaveBeenCalled();
    expect(instances[1].capture).toHaveBeenCalledTimes(1);
  });

  it('leaves the cookies that other sites use when asked to', () => {
    const doc = { cookie: 'ph_a=1', location: { hostname: 'run.wivvus.com' } };
    const written: string[] = [];
    Object.defineProperty(doc, 'cookie', { get: () => 'ph_a=1; other=1', set: value => written.push(value) });
    removePostHogStorage(false, doc as any);
    expect(written).toEqual(['ph_a=; max-age=0; path=/']);
    written.length = 0;
    removePostHogStorage(true, doc as any);
    expect(written).toEqual(['', '; domain=.run.wivvus.com', '; domain=.wivvus.com', '; domain=.com'].map(domain => `ph_a=; max-age=0; path=/${domain}`));
  });

  it('removes what PostHog stored on an earlier visit, and nothing else', () => {
    for (const storage of [localStorage, sessionStorage]) {
      storage.setItem('ph_old_posthog', '{}');
      storage.setItem('__ph_opt_in_out_old', '1');
      storage.setItem('graph_ph_mine', 'keep');
    }
    document.cookie = 'ph_old_posthog=1; path=/';
    document.cookie = 'graph_ph_mine=1; path=/';
    TestBed.inject(MetricsService).consentMissing(true);
    for (const storage of [localStorage, sessionStorage]) {
      expect(storage.getItem('ph_old_posthog')).toBeNull();
      expect(storage.getItem('__ph_opt_in_out_old')).toBeNull();
      expect(storage.getItem('graph_ph_mine')).toBe('keep');
      storage.removeItem('graph_ph_mine');
    }
    expect(document.cookie).not.toContain('ph_old_posthog');
    expect(document.cookie).toContain('graph_ph_mine');
    document.cookie = 'graph_ph_mine=; path=/; max-age=0';
  });
});
