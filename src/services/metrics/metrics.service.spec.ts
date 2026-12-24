import { NgZone, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import posthog from 'posthog-js';
import { environment } from '../../environments/environment.development';
import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  const methods = ['init', 'identify', 'reset', 'capture'] as const;
  const key = environment.posthogKey;
  let calls: { method: string, inZone: boolean }[];

  beforeEach(() => {
    calls = [];
    for (const method of methods) {
      spyOn(posthog, method as any).and.callFake(() => { calls.push({ method, inZone: NgZone.isInAngularZone() }); });
    }
    environment.posthogKey = 'test-key';
  });

  afterEach(() => { environment.posthogKey = key; });

  function useEverything(): void {
    const metrics = TestBed.inject(MetricsService);
    TestBed.inject(NgZone).run(() => {
      expect(NgZone.isInAngularZone()).toBeTrue();
      metrics.init();
      metrics.identify('1', {});
      metrics.reset();
      metrics.eventViewed(7, 'Park run');
    });
  }

  it('calls PostHog outside the Angular zone, so that its timers do not keep the app unstable', () => {
    useEverything();
    expect(calls).toEqual(methods.map(method => ({ method, inZone: false })));
    expect(posthog.capture).toHaveBeenCalledOnceWith('event_viewed', { event_id: 7, event_name: 'Park run' });
  });

  it('does nothing on the server', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    useEverything();
    expect(calls).toEqual([]);
  });

  it('leaves parameters out of every address, such as on the set-password and Google sign-in pages', () => {
    TestBed.inject(MetricsService).init();
    const config = (posthog.init as unknown as jasmine.Spy).calls.mostRecent().args[1];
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

  it('drops an event that it cannot clean, instead of failing or sending it as it is', () => {
    TestBed.inject(MetricsService).init();
    const config = (posthog.init as unknown as jasmine.Spy).calls.mostRecent().args[1];
    const event: any = { event: 'test', properties: {} };
    event.properties.self = event;
    expect(config.before_send(event)).toBeNull();
  });
});
