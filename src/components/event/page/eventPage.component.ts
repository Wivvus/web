import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, EventOption, RatingInfo, RatingInfoWithEvent, Sport } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { HeaderComponent } from '../../header/header.component';
import { EventStatComponent } from '../stat/eventStat.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { LinkifyPipe } from '../../../pipes/linkify.pipe';
import { escapeIcs } from '../../../utils/escape-ics';
import { formatEventDate, formatEventDateTime } from '../../../utils/event-time';

/**
 * The detail page shared by all sports. Stats for a particular sport are passed
 * as content, as <event-stat> elements, and shown after the start time.
 */
@Component({
  selector: 'event-page',
  standalone: true,
  imports: [CommonModule, MapComponent, HeaderComponent, EventStatComponent, LinkifyPipe],
  templateUrl: './eventPage.template.html',
  styleUrl: './eventPage.style.less'
})
export class EventPageComponent implements OnInit, OnDestroy {
  @Input({ required: true }) event!: Event;
  @Input({ required: true }) sport!: Sport;
  attendees: { name: string, avatar_url: string, option_text?: string }[] = [];
  isAttending: boolean = false;
  myOptionId: number | null = null;
  ratings: RatingInfo[] = [];
  ratingsAverage: number | null = null;
  creatorRatings: RatingInfoWithEvent[] = [];
  creatorRatingsAverage: number | null = null;
  showCreatorRatings: boolean = false;
  creatorRatingsLoaded: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private authService: AuthService,
    private seo: SeoService,
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    const autoAttend = this.route.snapshot.queryParamMap.get('attend') === 'true';

    this.seo.setEvent(this.event);
    this.metrics.eventViewed(this.event.id, this.event.name, this.sport);
    this.loadRatings(this.event.id);
    if (this.isLoggedIn) {
      this.loadAttendees(this.event.id, autoAttend);
    }
  }

  ngOnDestroy(): void {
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

  get canRate(): boolean {
    return this.isInPast && this.isAttending && !this.isOwner;
  }

  goToReview(): void {
    this.router.navigate([`/${this.sport}`, this.event.id, 'review']);
  }

  private loadAttendees(id: number, autoAttend = false): void {
    this.apiService.getAttendees(id, this.sport).subscribe({
      next: res => {
        this.attendees = res.attendees;
        this.isAttending = res.is_attending;
        this.myOptionId = res.my_option_id;
        this.event.attendee_count = res.attendees.length;
        if (autoAttend && !res.is_attending) {
          this.apiService.attend(id, null, this.sport).subscribe({
            next: () => this.loadAttendees(id)
          });
        }
      }
    });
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

  goToLogin(): void {
    const returnUrl = `/${this.sport}/${this.event.id}?attend=true`;
    this.router.navigate(['/login'], {
      queryParams: { returnUrl, message: `Login to join a ${this.sport}` }
    });
  }

  onAttend(optionId?: number | null): void {
    this.apiService.attend(this.event.id, optionId, this.sport).subscribe({
      next: () => this.loadAttendees(this.event.id)
    });
  }

  selectOption(option: EventOption): void {
    if (this.isAttending && this.myOptionId === option.id) return;
    this.onAttend(option.id);
  }

  get googleCalendarUrl(): string | null {
    if (!this.event.start_time) return null;
    const start = new Date(this.event.start_time);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const location = this.event.location?.lat && this.event.location?.long
      ? `${this.event.location.lat},${this.event.location.long}` : '';
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `wivvus.com - ${this.event.name}`,
      dates: `${fmt(start)}/${fmt(end)}`,
      details: `https://wivvus.com/${this.sport}/${this.event.id}`,
      location
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  downloadIcs(): void {
    if (!this.event.start_time) return;
    const start = new Date(this.event.start_time);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const location = this.event.location?.lat && this.event.location?.long
      ? `${this.event.location.lat},${this.event.location.long}` : '';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Wivvus//Wivvus//EN',
      'BEGIN:VEVENT',
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:wivvus.com - ${escapeIcs(this.event.name)}`,
      `DESCRIPTION:https://wivvus.com/${this.sport}/${this.event.id}`,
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
    this.apiService.dropAttendance(this.event.id, this.sport).subscribe({
      next: () => {
        this.metrics.eventDropped(this.event.id, this.sport);
        this.loadAttendees(this.event.id);
      }
    });
  }

  onEdit(): void {
    this.router.navigate([`/${this.sport}`, this.event.id, 'edit']);
  }

  onDelete(): void {
    if (!confirm(`Delete "${this.event.name}"? This cannot be undone.`)) return;
    this.apiService.deleteEvent(this.event.id, this.sport).subscribe({
      next: () => {
        this.metrics.eventDeleted(this.event.id, this.sport);
        this.router.navigate(['/']);
      },
      error: () => {}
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
    return this.sport === 'run'
      ? `https://run.wivvus.com/${this.event.id}`
      : `https://wivvus.com/${this.sport}/${this.event.id}`;
  }

  get shareText(): string {
    const date = this.event.start_time
      ? formatEventDate(this.event)
      : '';
    return `${this.sport === 'run' ? 'Run' : 'Ride'} with us at ${this.event.name} on ${date}, more info here: ${this.shareUrl}`;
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
