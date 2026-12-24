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
      metrics.eventViewed(7, 'Sunday loop', 'ride');
    });
  }

  it('calls PostHog outside the Angular zone, so that its timers do not keep the app unstable', () => {
    useEverything();
    expect(calls).toEqual(methods.map(method => ({ method, inZone: false })));
    expect(posthog.capture).toHaveBeenCalledOnceWith('event_viewed', { event_id: 7, event_name: 'Sunday loop', sport: 'ride' });
  });

  it('reports the sport that filters were used on', () => {
    TestBed.inject(MetricsService).filterUsed({ rideType: 'road' }, 'ride');
    expect(posthog.capture).toHaveBeenCalledOnceWith('filter_used', { filters: { rideType: 'road' }, sport: 'ride' });
  });

  describe('catching up with logins on other sites', () => {
    const user = { sub: '3', email: 'zoe@example.com', name: 'Zoe' };
    for (const [name, known, id, now, expected] of [
      ['a login', 'anonymous', 'random', user, ['identify']],
      ['a logout', 'identified', '3', null, ['reset']],
      ['another account', 'identified', '4', user, ['reset', 'identify']],
      ['no change', 'identified', '3', user, []],
      ['nobody logged in', 'anonymous', 'random', null, []],
    ] as const) {
      it(`notices ${name}`, () => {
        spyOn(posthog, 'get_property').and.returnValue(known);
        spyOn(posthog, 'get_distinct_id').and.returnValue(id);
        TestBed.inject(MetricsService).syncIdentity(now);
        expect(calls.map(call => call.method)).toEqual([...expected]);
        if (now && expected.length) expect(posthog.identify).toHaveBeenCalledOnceWith('3', { email: 'zoe@example.com', name: 'Zoe' });
      });
    }
  });

  it('does nothing on the server', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    useEverything();
    expect(calls).toEqual([]);
  });
});
