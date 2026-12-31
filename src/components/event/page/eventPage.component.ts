import { Component, Input, OnDestroy, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subscription, tap } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { EVENT_NOUNS, Event, RatingInfo, RatingInfoWithEvent, SignUpOption, Sport } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { HeaderComponent } from '../../header/header.component';
import { EventStatComponent } from '../stat/eventStat.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { LinkifyPipe } from '../../../pipes/linkify.pipe';
import { escapeIcs } from '../../../utils/escape-ics';
import { isFull, isOptionFull, placesTaken } from '../../../utils/event-limit';
import { formatPadelPrice } from '../../../utils/event-stats';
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
   * Joins with the option that was picked before logging in. The event may have changed since, so
   * nobody is joined with one that they didn't pick.
   */
  private attendAfterLogin(pickedOption: string | null): void {
    if (this.isAttending && (pickedOption === null || !this.hasChoice)) return;
    const option = this.options.find(({ id }) => (id === null ? null : `${id}`) === pickedOption);
    if (option && this.hasNoPlace(option)) {
      this.attendError = this.fullMessage(option);
    } else if (option) {
      this.selectOption(option);
    } else if (this.isInPast) {
      this.attendError = this.attendFailure({ status: 403 });
    } else if (pickedOption === null) {
      this.attendError = this.isFull ? this.eventFullMessage : `This ${this.noun} now has options. Please choose one to join.`;
    } else {
      this.attendError = this.goneMessage;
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

  /** The ways to join, of which there is always at least one. */
  get options(): SignUpOption[] {
    return this.event.sign_up_options;
  }

  /** Whether the options are shown. A single one without a text is only a button to join. */
  get hasChoice(): boolean {
    return !!this.options[0].text;
  }

  get isFull(): boolean {
    return isFull(this.event);
  }

  isOptionFull(option: SignUpOption): boolean {
    return isOptionFull(this.event, option);
  }

  placesTaken(option: SignUpOption): string {
    return placesTaken(option);
  }

  /** Only for padel, and '' if the details couldn't be loaded. */
  priceOf(option: SignUpOption): string {
    if (this.sport !== 'padel') return '';
    const price = formatPadelPrice(this.event, option);
    return option.price_per_player && price ? `Price per player: ${price}` : price;
  }

  /** Whether people who joined may not find a button that leads them to the login page, as those of full options are disabled. */
  get offerLogin(): boolean {
    return !this.isLoggedIn && this.options.some(option => this.isOptionFull(option));
  }

  /** What people who joined can do, also when the event is full. */
  get leaveActions(): string {
    return this.options.length > 1 ? 'change your option or drop out' : 'drop out';
  }

  isMine(option: SignUpOption): boolean {
    return this.isAttending && this.myOptionId === option.id;
  }

  /**
   * Whether this person can't choose the option because it is full. While it isn't known whether
   * they already have it, the API decides.
   */
  hasNoPlace(option: SignUpOption): boolean {
    return this.isOptionFull(option) && !this.isMine(option) && (!this.isLoggedIn || this.attendanceLoaded);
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
      this.event.sign_up_options = res.sign_up_options;
      this.attendanceLoaded = true;
    }));
  }

  /**
   * Sends a request to attend with an option, or to drop out without one, then reloads the
   * attendance. That also happens after a failure, as the API may have applied the request
   * anyway, or refused it because the options changed or filled up.
   */
  private changeAttendance(option: SignUpOption | null, request: Observable<unknown>): void {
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
        this.countMe(-1);
        this.isAttending = !!option;
        this.myOptionId = option?.id ?? null;
        this.countMe(1);
        // "Drop out" replaces "Join this run", so a double click must not use both.
        setTimeout(() => this.changingAttendance = false, 500);
        reload(() => '', `Your attendance was updated, but we couldn't refresh the list of ${this.attendeeWord}s.`);
      },
      error: err => {
        this.changingAttendance = false;
        const message = () => this.attendFailure(err, option);
        const applied = () => this.isAttending === !!option && (!option?.id || this.isMine(option));
        reload(() => applied() ? '' : message(), message());
      }
    });
  }

  /** Adds this person to the option that they have, or takes them off. */
  private countMe(change: 1 | -1): void {
    const mine = this.options.find(option => this.isMine(option));
    if (mine) mine.attendee_count += change;
  }

  private attendFailure(err: { status: number }, option: SignUpOption | null = null): string {
    if (err.status === 400) return this.goneMessage;
    if (err.status === 409 && option) return this.fullMessage(option);
    return this.failureMessage(err, 'updating your attendance');
  }

  private fullMessage(option: SignUpOption): string {
    const mine = this.options.find(other => this.isMine(other));
    if (!mine && (this.isFull || this.options.length === 1)) return this.eventFullMessage;
    // If the option had no text, the event has several since. The API then tried the first one.
    const full = `Sorry, “${option.text || this.options[0].text}” is full`;
    return mine ? `${full}, so you still have “${mine.text}”.` : `${full}. You can still choose another option.`;
  }

  private get eventFullMessage(): string {
    return `Sorry, this ${this.noun} is full, so you can't join it.`;
  }

  private get goneMessage(): string {
    const gone = 'The option you picked is no longer available';
    if (this.isFull && !this.isAttending) return `${gone}, and this ${this.noun} is full.`;
    if (this.hasChoice) return `${gone}. Please choose again.`;
    return this.isAttending ? `${gone}.` : `${gone}. You can still join this ${this.noun}.`;
  }

  /** Doesn't say that the action had no effect, as a lost response looks like a failure. */
  private failureMessage(err: { status: number }, action: string): string {
    switch (err.status) {
      case 401: return 'Your session has expired. Please log in again.';
      case 403: return `This ${this.noun} has already taken place.`;
      case 404: return `This ${this.noun} no longer exists.`;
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

  goToLogin(option: SignUpOption): void {
    const returnUrl = `/${this.sport}/${this.event.id}?attend=true${option.id === null ? '' : `&option=${option.id}`}`;
    this.router.navigate(['/login'], {
      queryParams: { returnUrl, message: `You need to log in to join this ${this.noun}` }
    });
  }

  selectOption(option: SignUpOption): void {
    if (this.isMine(option)) return;
    this.changeAttendance(option, this.apiService.attend(this.event.id, option.id, this.sport));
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
    this.changeAttendance(null, this.apiService.dropAttendance(this.event.id, this.sport)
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

  trackById(_: number, option: SignUpOption): number | null {
    return option.id;
  }

  trackByName(_: number, a: { name: string }): string {
    return a.name;
  }

  get attendeeGroups(): { label: string, attendees: { name: string, avatar_url: string, option_text?: string }[] }[] {
    if (!this.hasChoice) return [];
    const map = new Map<string, { name: string, avatar_url: string, option_text?: string }[]>();
    for (const opt of this.options) {
      map.set(opt.text, []);
    }
    for (const a of this.attendees) {
      const key = a.option_text ?? this.options[0].text;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return Array.from(map.entries()).map(([label, attendees]) => ({ label, attendees }));
  }
}
