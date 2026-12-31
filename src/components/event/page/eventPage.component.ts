import { Component, Input, OnDestroy, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subscription, tap } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { EVENT_NOUNS, Event, EventOption, RatingInfo, RatingInfoWithEvent, Sport } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { HeaderComponent } from '../../header/header.component';
import { EventStatComponent } from '../stat/eventStat.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { LinkifyPipe } from '../../../pipes/linkify.pipe';
import { escapeIcs } from '../../../utils/escape-ics';
import { isFull, placesTaken } from '../../../utils/event-limit';
import { formatEventDate, formatEventDateTime } from '../../../utils/event-time';
import { SAME_PAGE } from '../../../utils/same-page';
import { shareUrl } from '../../../utils/sites';
import { environment } from '../../../environments/environment.development';

const ATTENDEE_WORDS: Record<Sport, string> = { run: 'runner', ride: 'rider', padel: 'player' };

const INVITATIONS: Record<Sport, string> = { run: 'Run with us', ride: 'Ride with us', padel: 'Play padel with us' };

/** How long an event is in a calendar if it doesn't say. */
const DEFAULT_MINUTES = 60;

/**
 * The detail page shared by all sports. Stats for a particular sport are passed
 * as content, as <event-stat> elements, and shown after the start time. Content with a
 * "section" attribute is shown after the description, and with an "attend" attribute
 * just above the buttons to join.
 */
@Component({
  selector: 'event-page',
  standalone: true,
  imports: [CommonModule, RouterLink, MapComponent, HeaderComponent, EventStatComponent, LinkifyPipe],
  templateUrl: './eventPage.template.html',
  styleUrl: './eventPage.style.less'
})
export class EventPageComponent implements OnInit, OnDestroy {
  @Input({ required: true }) event!: Event;
  @Input({ required: true }) sport!: Sport;
  attendees: { name: string, avatar_url: string, option_text?: string }[] = [];
  isAttending: boolean = false;
  myOptionId: number | null = null;
  attendError = '';
  deleteError = '';
  changingAttendance = false;
  /** Whether the attendance shown is what the API last said. */
  private attendanceLoaded = false;
  private attendanceLoad?: Subscription;
  ratings: RatingInfo[] = [];
  ratingsAverage: number | null = null;
  creatorRatings: RatingInfoWithEvent[] = [];
  creatorRatingsAverage: number | null = null;
  showCreatorRatings: boolean = false;
  creatorRatingsLoaded: boolean = false;
  private platformId = inject(PLATFORM_ID);
  private destroyed = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private authService: AuthService,
    private seo: SeoService,
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const autoAttend = query.get('attend') === 'true';
    const pickedOption = query.get('option');

    if (isPlatformBrowser(this.platformId) && query.has('attend')) {
      // Continues afterwards, as this navigation sets the title again.
      this.removeAttendFromAddress().then(() => {
        if (!this.destroyed) this.start(autoAttend, pickedOption);
      });
    } else {
      this.start(autoAttend, pickedOption);
    }
  }

  /** Reloading or sharing the address must not sign anyone up again. */
  private removeAttendFromAddress(): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { attend: null, option: null },
      queryParamsHandling: 'merge',
      preserveFragment: true,
      replaceUrl: true,
      info: SAME_PAGE
    });
  }

  private start(autoAttend: boolean, pickedOption: string | null): void {
    this.seo.setEvent(this.event);
    this.metrics.eventViewed(this.event.id, this.event.name, this.sport);
    this.loadRatings(this.event.id);
    if (this.isLoggedIn) {
      this.attendanceLoad = this.loadAttendees().subscribe({
        next: () => {
          if (autoAttend) this.attendAfterLogin(pickedOption);
        },
        error: err => {
          if (autoAttend) this.attendError = this.attendFailure(err);
        }
      });
    }
  }

  /**
   * Joins with the option that was picked before logging in. The event may have changed since,
   * and the API doesn't check the option, so nobody is joined with one that they didn't pick.
   */
  private attendAfterLogin(pickedOption: string | null): void {
    if (this.noPlace) {
      this.attendError = this.attendFailure({ status: 409 });
      return;
    }
    const options = this.event.options ?? [];
    const option = options.find(({ id }) => String(id) === pickedOption);
    if (option) {
      this.selectOption(option);
    } else if (this.isAttending && (pickedOption === null || !options.length)) {
      return;
    } else if (pickedOption === null && !options.length) {
      this.changeAttendance(true, this.apiService.attend(this.event.id, null, this.sport));
    } else if (this.isInPast) {
      this.attendError = this.attendFailure({ status: 403 });
    } else if (pickedOption === null) {
      this.attendError = `This ${this.noun} now has options. Please choose one to join.`;
    } else {
      this.attendError = 'The option you picked is no longer available. '
        + (options.length ? 'Please choose again.' : `You can still join this ${this.noun}.`);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.seo.removeStructuredData();
  }

  toggleCreatorRatings(): void {
    this.showCreatorRatings = !this.showCreatorRatings;
    if (this.showCreatorRatings && !this.creatorRatingsLoaded) {
      this.apiService.getCreatorRatings(this.event.creator_id).subscribe({
        next: res => {
          this.creatorRatings = res.ratings;
          this.creatorRatingsAverage = res.average;
          this.creatorRatingsLoaded = true;
        }
      });
    }
  }

  private loadRatings(id: number): void {
    this.apiService.getRatings(id, this.sport).subscribe({
      next: res => {
        this.ratings = res.ratings;
        this.ratingsAverage = res.average;
      }
    });
  }

  get isInPast(): boolean {
    return new Date(this.event.start_time) < new Date();
  }

  get isFull(): boolean {
    return isFull(this.event);
  }

  get placesTaken(): string {
    return placesTaken(this.event);
  }

  /** What people who joined can do, also when the event is full. */
  get leaveActions(): string {
    return this.event.options?.length ? 'change your option or drop out' : 'drop out';
  }

  /**
   * Whether this person can't join because the event is full. While it isn't known whether they
   * already have, the API decides, so that they aren't kept from changing their option.
   */
  get noPlace(): boolean {
    return this.isFull && !this.isAttending && (!this.isLoggedIn || this.attendanceLoaded);
  }

  get canRate(): boolean {
    return this.isInPast && this.isAttending && !this.isOwner;
  }

  goToReview(): void {
    this.router.navigate([`/${this.sport}`, this.event.id, 'review']);
  }

  private loadAttendees() {
    return this.apiService.getAttendees(this.event.id, this.sport).pipe(tap(res => {
      this.attendees = res.attendees;
      this.isAttending = res.is_attending;
      this.myOptionId = res.my_option_id;
      this.event.attendee_count = res.attendees.length;
      // Missing from an older API.
      if (res.max_attendees !== undefined) this.event.max_attendees = res.max_attendees;
      this.attendanceLoaded = true;
    }));
  }

  /**
   * Sends a request to attend or drop, then reloads the attendance. That also
   * happens after a failure, as the API may have applied the request anyway.
   */
  private changeAttendance(attending: boolean, request: Observable<unknown>, optionId: number | null = null): void {
    if (this.changingAttendance) return;
    this.changingAttendance = true;
    this.attendError = '';
    // A load that started before this change could bring back the old attendance.
    this.attendanceLoad?.unsubscribe();
    const reload = (errorAfterReload: () => string, errorIfReloadFails: string) => {
      this.attendanceLoad = this.loadAttendees().subscribe({
        next: () => this.attendError = errorAfterReload(),
        error: () => this.attendError = errorIfReloadFails
      });
    };

    request.subscribe({
      next: () => {
        // Keeps the buttons right even if the reload fails.
        this.isAttending = attending;
        this.myOptionId = optionId;
        this.attendanceLoaded = false;
        // "Drop out" replaces "Join this run", so a double click must not use both.
        setTimeout(() => this.changingAttendance = false, 500);
        reload(() => '', `Your attendance was updated, but we couldn't refresh the list of ${this.attendeeWord}s.`);
      },
      error: err => {
        this.changingAttendance = false;
        const message = this.attendFailure(err);
        const applied = () => this.isAttending === attending && (optionId === null || this.myOptionId === optionId);
        reload(() => applied() ? '' : message, message);
      }
    });
  }

  private attendFailure(err: { status: number }): string {
    return this.failureMessage(err, 'updating your attendance');
  }

  /** Doesn't say that the action had no effect, as a lost response looks like a failure. */
  private failureMessage(err: { status: number }, action: string): string {
    switch (err.status) {
      case 401: return 'Your session has expired. Please log in again.';
      case 403: return `This ${this.noun} has already taken place.`;
      case 404: return `This ${this.noun} no longer exists.`;
      case 409: return `Sorry, this ${this.noun} is full, so you can't join it.`;
      default: return `Sorry, something went wrong while ${action}. Please try again.`;
    }
  }

  /** What to call this event in a sentence. */
  get noun(): string {
    return EVENT_NOUNS[this.sport];
  }

  get attendeeWord(): string {
    return ATTENDEE_WORDS[this.sport];
  }

  get pin(): LatLng | undefined {
    if (this.event.location?.lat && this.event.location?.long) {
      return { lat: this.event.location.lat, lng: this.event.location.long };
    }
    return undefined;
  }

  get isLoggedIn(): boolean {
    return this.authService.isAuthenticated();
  }

  get isOwner(): boolean {
    const user = this.authService.getUser();
    return !!user && !!user.db_id && this.event.creator_id === user.db_id;
  }

  goToLogin(option?: EventOption): void {
    const returnUrl = `/${this.sport}/${this.event.id}?attend=true${option ? `&option=${option.id}` : ''}`;
    this.router.navigate(['/login'], {
      queryParams: { returnUrl, message: `You need to log in to join this ${this.noun}` }
    });
  }

  onAttend(optionId?: number | null): void {
    this.changeAttendance(true, this.apiService.attend(this.event.id, optionId, this.sport), optionId);
  }

  selectOption(option: EventOption): void {
    if (this.isAttending && this.myOptionId === option.id) return;
    this.onAttend(option.id);
  }

  /** The start and end for calendars, in UTC. Only padel events say how long they are. */
  private get calendarTimes(): { start: string, end: string } {
    const start = new Date(this.event.start_time);
    const minutes = this.event.padel?.duration_minutes || DEFAULT_MINUTES;
    const end = new Date(start.getTime() + minutes * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    return { start: fmt(start), end: fmt(end) };
  }

  get googleCalendarUrl(): string | null {
    if (!this.event.start_time) return null;
    const { start, end } = this.calendarTimes;
    const location = this.event.location?.lat && this.event.location?.long
      ? `${this.event.location.lat},${this.event.location.long}` : '';
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `wivvus.com - ${this.event.name}`,
      dates: `${start}/${end}`,
      details: `${environment.appUrl}/${this.sport}/${this.event.id}`,
      location
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  downloadIcs(): void {
    if (!this.event.start_time) return;
    const { start, end } = this.calendarTimes;
    const location = this.event.location?.lat && this.event.location?.long
      ? `${this.event.location.lat},${this.event.location.long}` : '';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Wivvus//Wivvus//EN',
      'BEGIN:VEVENT',
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:wivvus.com - ${escapeIcs(this.event.name)}`,
      `DESCRIPTION:${environment.appUrl}/${this.sport}/${this.event.id}`,
      location ? `LOCATION:${escapeIcs(location)}` : '',
      'END:VEVENT',
      'END:VCALENDAR'
    ].filter(Boolean);
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.event.name.replace(/[^a-z0-9]/gi, '_')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  onDrop(): void {
    this.changeAttendance(false, this.apiService.dropAttendance(this.event.id, this.sport)
      .pipe(tap(() => this.metrics.eventDropped(this.event.id, this.sport))));
  }

  onEdit(): void {
    this.router.navigate([`/${this.sport}`, this.event.id, 'edit']);
  }

  onDelete(): void {
    if (!confirm(`Delete "${this.event.name}"? This cannot be undone.`)) return;
    this.deleteError = '';
    this.apiService.deleteEvent(this.event.id, this.sport).subscribe({
      next: () => {
        this.metrics.eventDeleted(this.event.id, this.sport);
        if (this.destroyed) return;
        this.router.navigate(['/']);
      },
      error: err => this.deleteError = this.failureMessage(err, `deleting this ${this.noun}`)
    });
  }

  get formattedStartTime(): string {
    return formatEventDateTime(this.event);
  }

  /** The pin's address, or '' if its city isn't known. */
  get formattedAddress(): string {
    const address = this.event.address;
    if (!address?.city) return '';
    const country = address.country_code && new Intl.DisplayNames(['en'], { type: 'region' }).of(address.country_code);
    return [address.street, `${address.postcode} ${address.city}`.trim(), address.region, country].filter(Boolean).join(', ');
  }

  get shareUrl(): string {
    return shareUrl(this.sport, this.event.id);
  }

  get shareText(): string {
    const date = this.event.start_time
      ? formatEventDate(this.event)
      : '';
    return `${INVITATIONS[this.sport]} at ${this.event.name} on ${date}, more info here: ${this.shareUrl}`;
  }

  shareTelegram(): void {
    window.open(`https://t.me/share/url?url=${encodeURIComponent(this.shareUrl)}&text=${encodeURIComponent(this.shareText)}`, '_blank');
  }

  shareWhatsApp(): void {
    window.open(`https://wa.me/?text=${encodeURIComponent(this.shareText)}`, '_blank');
  }

  shareSignal(): void {
    if (navigator.share) {
      navigator.share({ title: this.event.name, text: this.shareText, url: this.shareUrl });
    } else {
      this.copyLink();
    }
  }

  linkCopied = false;

  copyLink(): void {
    navigator.clipboard.writeText(this.shareUrl).then(() => {
      this.linkCopied = true;
      setTimeout(() => this.linkCopied = false, 2000);
    });
  }

  trackByName(_: number, a: { name: string }): string {
    return a.name;
  }

  get attendeeGroups(): { label: string, attendees: { name: string, avatar_url: string, option_text?: string }[] }[] {
    if (!this.event.options?.length) return [];
    const map = new Map<string, { name: string, avatar_url: string, option_text?: string }[]>();
    for (const opt of this.event.options) {
      map.set(opt.text, []);
    }
    for (const a of this.attendees) {
      const key = a.option_text ?? this.event.options[0].text;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return Array.from(map.entries()).map(([label, attendees]) => ({ label, attendees }));
  }
}
