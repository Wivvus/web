import { Injectable, NgZone, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import posthog, { PostHog, PostHogConfig } from 'posthog-js';
import { EventFilters, Sport, SportFilter } from '../../models/event.model';
import { environment } from '../../environments/environment.development';
import { stripQueries } from '../../utils/strip-queries';
import { CookieChoiceService } from '../cookie-choice/cookie-choice.service';
import type { UserInfo } from '../authentication/login-storage';
import { removePostHogStorage } from './posthog-storage';

/**
 * The cookie page lists what is collected, so it may not depend on the settings
 * of the PostHog project. Anything switched on here must be added to that page
 * too, and VERSION increased in cookie-choice.service.ts to ask everyone again.
 *
 * The version of posthog-js is pinned in package.json, because consent and the
 * cookie page depend on how it works. Check both when updating it.
 */
const CONFIG: Partial<PostHogConfig> = {
  api_host: environment.posthogHost,
  capture_pageview: false,
  capture_pageleave: true,
  autocapture: true,
  advanced_disable_flags: true, // also stops it from loading the project's settings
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
  // Both kinds of console log capture. The first skips before_send.
  logs: { captureConsoleLogs: false },
  enable_recording_console_log: false,
  before_send: event => {
    try {
      // Page addresses can hold things that aren't for statistics.
      return stripQueries(event);
    } catch {
      return null;
    }
  },
  // before_send cleans only what is sent. This leaves these values, and advertising IDs, out of the address that PostHog stores.
  mask_personal_data_properties: true,
  custom_personal_data_properties: ['token', 'code', 'state'],
  // Compressed parts of recordings can't be cleaned, and trying to would damage them. Requests are still compressed as a whole.
  session_recording: { compress_events: false },
  // We don't use them, and their requests hold page addresses but skip before_send.
  advanced_disable_feature_flags: true,
};

@Injectable({ providedIn: 'root' })
export class MetricsService {
  private platformId = inject(PLATFORM_ID);
  private zone = inject(NgZone);
  private cookieChoice = inject(CookieChoiceService);
  /** Only set while there is consent. */
  private posthog: PostHog | null = null;
  private instances = 0;

  /**
   * All PostHog calls must go through here, as nothing may be stored or sent
   * without consent. Its timers would also stop the app from ever becoming
   * stable, and until then Angular keeps answering requests from the
   * server-rendered responses, so pages show old data.
   */
  private send(call: (posthog: PostHog) => void): void {
    const instance = this.posthog;
    if (instance) this.zone.runOutsideAngular(() => call(instance));
  }

  /** Consent was given, now or on an earlier visit: starts PostHog. */
  consentGiven(user: UserInfo | null): void {
    if (this.posthog || !environment.posthogKey || !isPlatformBrowser(this.platformId)) return;
    // Each time a new instance, as the old one may still have events waiting.
    const name = `consent-${++this.instances}`;
    const instance = this.zone.runOutsideAngular(() => posthog.init(environment.posthogKey, { ...CONFIG }, name));
    this.posthog = instance;
    // PostHog checks this flag before it captures anything, and before it sends events that were
    // waiting, which skip before_send. Consent can have been withdrawn on another of our sites
    // since, which not all browsers tell us. Once stopped, this instance never starts again.
    Object.defineProperty(instance, '__loaded', {
      get: () => this.posthog === instance && this.cookieChoice.readAgain() === 'accepted',
    });
    this.syncIdentity(user);
  }

  /**
   * There is no consent, or not any more: stops PostHog and removes what it stored. Our other
   * sites share its cookie, so that is only removed if there is no consent on any of them.
   */
  consentMissing(onAllSites: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.send(posthog => posthog.set_config({ disable_persistence: true }));
    // Opting out would still send the events that are waiting. This stops them too, see above.
    this.posthog = null;
    removePostHogStorage(onAllSites);
  }

  identify(userId: string, properties: { email?: string; name?: string }): void {
    this.send(posthog => posthog.identify(userId, properties));
  }

  reset(): void {
    this.send(posthog => posthog.reset());
  }

  /**
   * Catches up with who is logged in. PostHog remembers people between visits, and shares its
   * cookie between our sites, but prefers what it remembers for each site.
   */
  syncIdentity(user: UserInfo | null): void {
    this.send(posthog => {
      const known = posthog.get_property('$user_state') === 'identified';
      if (user && known && posthog.get_distinct_id() === user.sub) return;
      if (known) posthog.reset();
      if (user) posthog.identify(user.sub, { email: user.email, name: user.name });
    });
  }

  pageViewed(path: string): void {
    this.send(posthog => posthog.capture('$pageview', { path }));
  }

  notFoundHit(path: string): void {
    this.send(posthog => posthog.capture('404_hit', { path }));
  }

  // Auth
  loginCompleted(method: 'google' | 'email'): void {
    this.send(posthog => posthog.capture('login_completed', { method }));
  }

  signupCompleted(method: 'google' | 'email'): void {
    this.send(posthog => posthog.capture('signup_completed', { method }));
  }

  passwordResetRequested(): void {
    this.send(posthog => posthog.capture('password_reset_requested'));
  }

  accountDeleted(): void {
    this.send(posthog => posthog.capture('account_deleted'));
  }

  // Events (the API reports event_created and event_attended)
  eventViewed(eventId: number, eventName: string, sport: Sport): void {
    this.send(posthog => posthog.capture('event_viewed', { event_id: eventId, event_name: eventName, sport }));
  }

  eventDropped(eventId: number, sport: Sport): void {
    this.send(posthog => posthog.capture('event_dropped', { event_id: eventId, sport }));
  }

  eventEdited(eventId: number, sport: Sport): void {
    this.send(posthog => posthog.capture('event_edited', { event_id: eventId, sport }));
  }

  eventDeleted(eventId: number, sport: Sport): void {
    this.send(posthog => posthog.capture('event_deleted', { event_id: eventId, sport }));
  }

  // Discovery
  filterUsed(filters: EventFilters, sport: SportFilter): void {
    this.send(posthog => posthog.capture('filter_used', { filters, sport }));
  }

  viewSwitched(view: 'list' | 'map'): void {
    this.send(posthog => posthog.capture('view_switched', { view }));
  }

  // Abandonment
  createEventAbandoned(properties: { sport: Sport; filled_name: boolean; filled_location: boolean; filled_time: boolean }): void {
    this.send(posthog => posthog.capture('create_event_abandoned', properties));
  }

  registerAbandoned(properties: { filled_email: boolean }): void {
    this.send(posthog => posthog.capture('register_abandoned', properties));
  }

  // API performance
  apiResponse(method: string, endpoint: string, status: number, durationMs: number): void {
    this.send(posthog => posthog.capture('api_response', { method, endpoint, status, duration_ms: durationMs }));
  }
}
