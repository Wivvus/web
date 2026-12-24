import { Injectable, NgZone, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import posthog, { PostHog } from 'posthog-js';
import { EventFilters, Sport, SportFilter } from '../../models/event.model';
import { environment } from '../../environments/environment.development';

@Injectable({ providedIn: 'root' })
export class MetricsService {
  private platformId = inject(PLATFORM_ID);
  private zone = inject(NgZone);

  /**
   * All PostHog calls must go through here. Its timers would otherwise stop the
   * app from ever becoming stable, and until then Angular keeps answering
   * requests from the server-rendered responses, so pages show old data.
   */
  private send(call: (posthog: PostHog) => void): void {
    if (isPlatformBrowser(this.platformId)) this.zone.runOutsideAngular(() => call(posthog));
  }

  init(): void {
    if (!environment.posthogKey) return;
    this.send(posthog => posthog.init(environment.posthogKey, {
      api_host: environment.posthogHost,
      capture_pageview: false,
      capture_pageleave: true,
    }));
  }

  identify(userId: string, properties: { email?: string; name?: string }): void {
    this.send(posthog => posthog.identify(userId, properties));
  }

  reset(): void {
    this.send(posthog => posthog.reset());
  }

  /**
   * Catches up with a login or logout on another of our sites. PostHog shares its cookie
   * between them, but prefers what it remembers for each site.
   */
  syncIdentity(user: { sub: string; email: string; name: string } | null): void {
    if (!environment.posthogKey) return;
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
