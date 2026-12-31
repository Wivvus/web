import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { AdminEventFilters, AdminEventsPage } from '../../models/admin-event.model';
import { AdminUser, AdminUserDetails, AdminUsersPage } from '../../models/admin-user.model';
import { environment } from '../../environments/environment.development';
import { Event, EventFilters, GpxSummary, RatingInfo, RatingInfoWithEvent, SignUpOption, Sport, SportFilter } from '../../models/event.model';
import { knownEvents } from '../../utils/sport-filter';

export interface UserData {
  message: string;
  user: {
    Email: string;
    Name: string;
    ID: string;
  };
  data: string[];
}

export interface UserProfile {
  email: string;
  name: string;
  picture: string;
  role: string;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /** Requests with the same creationKey create a single event, with the details that reach the API last. */
  createEvent(event: Event, sport: Sport, creationKey: string): Observable<any> {
      return this.http.post(`${this.apiUrl}/${sport}`, { ...this.eventPayload(event), creation_key: creationKey })
  }

  getEvents(
    bbox?: { latMin: number, latMax: number, lngMin: number, lngMax: number },
    filters?: EventFilters,
    sport: SportFilter = 'all'
  ): Observable<Event[]> {
    const parts: string[] = [`sport=${sport}`];
    if (bbox) {
      parts.push(`lat_min=${bbox.latMin}&lat_max=${bbox.latMax}&lng_min=${bbox.lngMin}&lng_max=${bbox.lngMax}`);
    }
    if (filters?.minPace) parts.push(`min_pace=${filters.minPace}`);
    if (filters?.maxPace) parts.push(`max_pace=${filters.maxPace}`);
    if (filters?.minSpeed) parts.push(`min_speed=${filters.minSpeed}`);
    if (filters?.maxSpeed) parts.push(`max_speed=${filters.maxSpeed}`);
    if (filters?.rideType) parts.push(`ride_type=${filters.rideType}`);
    if (filters?.level) parts.push(`level=${filters.level}`);
    if (filters?.minLength) parts.push(`min_length=${filters.minLength}`);
    if (filters?.maxLength) parts.push(`max_length=${filters.maxLength}`);
    if (filters?.dateFrom) parts.push(`date_from=${filters.dateFrom}`);
    return this.http.get<Event[]>(`${this.apiUrl}/events?${parts.join('&')}`).pipe(map(knownEvents));
  }

  getEvent(id: number, sport: Sport = 'run'): Observable<Event> {
    return this.http.get<Event>(`${this.apiUrl}/${sport}/${id}`);
  }

  updateEvent(id: number, event: Event, sport: Sport = 'run'): Observable<Event> {
    return this.http.put<Event>(`${this.apiUrl}/${sport}/${id}`, this.eventPayload(event));
  }

  // The server resolves start_time_local in the event's timezone (derived from
  // its location), so don't send a browser-computed start_time alongside it.
  //
  // An event from the API still has the fields of older versions of this website. They must not be
  // sent back: the API ignores sign_up_options in a request with "options", whatever its value.
  private eventPayload(event: Event): any {
    const { start_time, options, max_attendees, sign_up_options, padel, ...rest } = event as any;
    const payload = {
      ...rest,
      sign_up_options: (sign_up_options as SignUpOption[]).map(({ attendee_count, ...option }) => option),
    };
    if (!event.start_time_local) payload.start_time = start_time;
    if (padel) {
      const { price_per_player, ...details } = padel;
      payload.padel = details;
    }
    return payload;
  }

  deleteEvent(id: number, sport: Sport = 'run'): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${sport}/${id}`);
  }

  // The admin routes work for everyone's events, including past ones, but only for admins.

  getAdminEvents({ search, sport, from, to, page }: AdminEventFilters): Observable<AdminEventsPage> {
    const parts = [`sport=${sport}`, `page=${page}`];
    if (search) parts.push(`q=${encodeURIComponent(search)}`);
    if (from) parts.push(`date_from=${from}`);
    if (to) parts.push(`date_to=${to}`);
    return this.http.get<AdminEventsPage>(`${this.apiUrl}/admin/events?${parts.join('&')}`).pipe(map(knownEventsOfPage));
  }

  /** The events that a user organises, or those of others that they attend. */
  getAdminUserEvents(userId: number, role: 'organiser' | 'attendee', page: number): Observable<AdminEventsPage> {
    return this.http.get<AdminEventsPage>(`${this.apiUrl}/admin/events?${role}=${userId}&page=${page}`).pipe(map(knownEventsOfPage));
  }

  /** The search isn't in the address, because it can be an email address and the API logs addresses. */
  getAdminUsers(search: string, page: number): Observable<AdminUsersPage> {
    return this.http.post<AdminUsersPage>(`${this.apiUrl}/admin/users/search?page=${page}`, { q: search });
  }

  getAdminUser(id: number): Observable<AdminUserDetails> {
    return this.http.get<AdminUserDetails>(`${this.apiUrl}/admin/user/${id}`);
  }

  renameUserAsAdmin(id: number, name: string): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${this.apiUrl}/admin/user/${id}`, { name });
  }

  /** Returns how many emails are sent about cancelled events. */
  deleteUserAsAdmin(id: number): Observable<{ emails: number }> {
    return this.http.delete<{ emails: number }>(`${this.apiUrl}/admin/user/${id}`);
  }

  updateEventAsAdmin(id: number, event: Event, sport: Sport): Observable<Event> {
    return this.http.put<Event>(`${this.apiUrl}/admin/${sport}/${id}`, this.eventPayload(event));
  }

  /** Returns how many people are emailed that the event is cancelled. */
  deleteEventAsAdmin(id: number, sport: Sport): Observable<{ emails: number }> {
    return this.http.delete<{ emails: number }>(`${this.apiUrl}/admin/${sport}/${id}`);
  }

  uploadGpxAsAdmin(rideId: number, file: File): Observable<GpxSummary> {
    return this.http.put<GpxSummary>(`${this.apiUrl}/admin/ride/${rideId}/gpx`, this.gpxForm(file));
  }

  deleteGpxAsAdmin(rideId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/admin/ride/${rideId}/gpx`);
  }

  deleteAccount(): Observable<any> {
    return this.http.delete(`${this.apiUrl}/user`);
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/auth/forgot-password`, { email });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/auth/change-password`, { current_password: currentPassword, new_password: newPassword });
  }

  uploadAvatar(file: File): Observable<{ avatar_url: string }> {
    const form = new FormData();
    form.append('avatar', file);
    return this.http.post<{ avatar_url: string }>(`${this.apiUrl}/user/avatar`, form);
  }

  /** Reads a GPX file without storing it. */
  parseGpx(file: File): Observable<GpxSummary> {
    return this.http.post<GpxSummary>(`${this.apiUrl}/gpx/parse`, this.gpxForm(file));
  }

  /** Adds or replaces the ride's GPX file. */
  uploadGpx(rideId: number, file: File): Observable<GpxSummary> {
    return this.http.put<GpxSummary>(`${this.apiUrl}/ride/${rideId}/gpx`, this.gpxForm(file));
  }

  deleteGpx(rideId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/ride/${rideId}/gpx`);
  }

  private gpxForm(file: File): FormData {
    const form = new FormData();
    form.append('gpx', file);
    return form;
  }

  getRatings(id: number, sport: Sport = 'run'): Observable<{ ratings: RatingInfo[], average: number | null }> {
    return this.http.get<any>(`${this.apiUrl}/${sport}/${id}/ratings`);
  }

  getCreatorRatings(userId: number): Observable<{ ratings: RatingInfoWithEvent[], average: number | null }> {
    return this.http.get<any>(`${this.apiUrl}/user/${userId}/ratings`);
  }

  rateEvent(id: number, score: number, comment: string, sport: Sport = 'run'): Observable<any> {
    return this.http.post(`${this.apiUrl}/${sport}/${id}/rate`, { score, comment });
  }

  getAttendees(id: number, sport: Sport = 'run'): Observable<{ attendees: { name: string, avatar_url: string, option_text?: string }[], is_attending: boolean, my_option_id: number | null, sign_up_options: SignUpOption[] }> {
    return this.http.get<any>(`${this.apiUrl}/${sport}/${id}/attendees`);
  }

  attend(id: number, optionId?: number | null, sport: Sport = 'run'): Observable<any> {
    return this.http.post(`${this.apiUrl}/${sport}/${id}/attend`, optionId != null ? { option_id: optionId } : {});
  }

  dropAttendance(id: number, sport: Sport = 'run'): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${sport}/${id}/attend`);
  }

  /**
   * Get user-specific data
   */
  getUserData(): Observable<UserData> {
    return this.http.get<UserData>(`${this.apiUrl}/user/data`);
  }

  /**
   * Get user profile
   */
  getUserProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.apiUrl}/user/profile`);
  }

  getUserEvents(): Observable<Event[]> {
    return this.http.get<Event[]>(`${this.apiUrl}/user/events`).pipe(map(knownEvents));
  }

  /**
   * Health check (public endpoint - no auth required)
   */
  healthCheck(): Observable<{ status: string }> {
    return this.http.get<{ status: string }>(`${this.apiUrl}/health`);
  }
}

/** The total still counts the events that are left out, as the API's pages do. */
function knownEventsOfPage(page: AdminEventsPage): AdminEventsPage {
  return { ...page, events: knownEvents(page.events) };
}
