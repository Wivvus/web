import { Injectable, NgZone, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import posthog, { PostHog } from 'posthog-js';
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

  // Events
  eventViewed(eventId: number, eventName: string): void {
    this.send(posthog => posthog.capture('event_viewed', { event_id: eventId, event_name: eventName }));
  }

  eventCreated(eventId: number): void {
    this.send(posthog => posthog.capture('event_created', { event_id: eventId }));
  }

  eventAttended(eventId: number): void {
    this.send(posthog => posthog.capture('event_attended', { event_id: eventId }));
  }

  eventDropped(eventId: number): void {
    this.send(posthog => posthog.capture('event_dropped', { event_id: eventId }));
  }

  eventEdited(eventId: number): void {
    this.send(posthog => posthog.capture('event_edited', { event_id: eventId }));
  }

  eventDeleted(eventId: number): void {
    this.send(posthog => posthog.capture('event_deleted', { event_id: eventId }));
  }

  // Discovery
  filterUsed(filters: Record<string, any>): void {
    this.send(posthog => posthog.capture('filter_used', { filters }));
  }

  viewSwitched(view: 'list' | 'map'): void {
    this.send(posthog => posthog.capture('view_switched', { view }));
  }

  // Abandonment
  createEventAbandoned(properties: { filled_name: boolean; filled_location: boolean; filled_time: boolean }): void {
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
