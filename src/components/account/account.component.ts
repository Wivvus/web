import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HeaderComponent } from '../header/header.component';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/authentication/auth.service';
import { ApiService } from '../../services/api/api.service';
import { SiteService } from '../../services/site/site.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { Event as RunEvent, RatingInfoWithEvent } from '../../models/event.model';
import { SportIconComponent } from '../event/sportIcon/sportIcon.component';
import { EventsLoadErrorComponent } from '../event/loadError/eventsLoadError.component';
import { formatEventDate } from '../../utils/event-time';
import { safeReturnUrl } from '../../utils/return-url';

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HeaderComponent, SportIconComponent, EventsLoadErrorComponent],
  templateUrl: './account.template.html',
  styleUrl: './account.style.less'
})
export class AccountComponent implements OnInit {
  activeSection: 'settings' | 'events' | 'ratings' = 'settings';

  // Settings
  name: string = '';
  email: string = '';
  avatarUrl: string = '';
  isAdmin = false;
  isLocalAuth = false;
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  passwordError: string | null = null;
  passwordSuccess = false;
  passwordLoading = false;
  avatarLoading = false;
  avatarError: string | null = null;

  // Ratings
  myRatings: RatingInfoWithEvent[] = [];
  myRatingsAverage: number | null = null;
  ratingsLoading = false;
  ratingsFailed = false;

  // Events
  userEvents: RunEvent[] = [];
  eventsLoading = false;
  eventsFailed = false;
  expandedEventIds = new Set<number>();
  eventAttendees: Record<number, { name: string; avatar_url: string }[]> = {};
  attendeesLoading = new Set<number>();

  constructor(
    private authService: AuthService,
    private apiService: ApiService,
    private router: Router,
    private route: ActivatedRoute,
    private metrics: MetricsService,
    private site: SiteService
  ) {}

  ngOnInit(): void {
    this.isLocalAuth = this.authService.getProvider() === 'local';
    this.apiService.getUserProfile().subscribe({
      next: profile => {
        this.name = profile.name;
        this.email = profile.email;
        this.isAdmin = profile.role === 'admin';
        this.avatarUrl = this.authService.getUser()?.picture || '';
      }
    });
  }

  switchSection(section: 'settings' | 'events' | 'ratings'): void {
    this.activeSection = section;
    if (section === 'events' && this.userEvents.length === 0) {
      this.loadUserEvents();
    }
    if (section === 'ratings' && this.myRatings.length === 0) {
      this.loadMyRatings();
    }
  }

  loadMyRatings(): void {
    if (this.ratingsLoading) return;
    const userId = this.authService.getUser()?.db_id;
    if (!userId) return;
    this.ratingsLoading = true;
    this.apiService.getCreatorRatings(userId).subscribe({
      next: res => {
        this.myRatings = res.ratings;
        this.myRatingsAverage = res.average;
        this.ratingsLoading = false;
        this.ratingsFailed = false;
      },
      error: () => {
        this.ratingsLoading = false;
        this.ratingsFailed = true;
      }
    });
  }

  loadUserEvents(): void {
    if (this.eventsLoading) return;
    this.eventsLoading = true;
    this.apiService.getUserEvents().subscribe({
      next: events => {
        this.userEvents = events;
        this.eventsLoading = false;
        this.eventsFailed = false;
      },
      error: () => {
        this.eventsLoading = false;
        this.eventsFailed = true;
      }
    });
  }

  toggleExpand(event: RunEvent): void {
    if (this.expandedEventIds.has(event.id)) {
      this.expandedEventIds.delete(event.id);
    } else {
      this.expandedEventIds.add(event.id);
      if (!this.eventAttendees[event.id]) {
        this.attendeesLoading.add(event.id);
        this.apiService.getAttendees(event.id, event.sport).subscribe({
          next: res => {
            this.eventAttendees[event.id] = res.attendees;
            this.attendeesLoading.delete(event.id);
          },
          error: () => this.attendeesLoading.delete(event.id)
        });
      }
    }
  }

  isExpanded(event: RunEvent): boolean {
    return this.expandedEventIds.has(event.id);
  }

  isAttendeeLoading(event: RunEvent): boolean {
    return this.attendeesLoading.has(event.id);
  }

  eventDate(event: RunEvent): string {
    return formatEventDate(event, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  isInFuture(event: RunEvent): boolean {
    return new Date(event.start_time) > new Date();
  }

  viewEvent(event: RunEvent): void {
    this.router.navigate([`/${event.sport ?? 'run'}`, event.id]);
  }

  editEvent(event: RunEvent): void {
    this.router.navigate([`/${event.sport ?? 'run'}`, event.id, 'edit']);
  }

  deleteUserEvent(event: RunEvent): void {
    if (!confirm(`Delete "${event.name}"? This cannot be undone.`)) return;
    this.apiService.deleteEvent(event.id, event.sport).subscribe({
      next: () => {
        this.userEvents = this.userEvents.filter(e => e.id !== event.id);
        this.metrics.eventDeleted(event.id, event.sport ?? 'run');
      },
      error: () => alert('Failed to delete event. Please try again.')
    });
  }

  changePassword(): void {
    this.passwordError = null;
    if (this.newPassword !== this.confirmPassword) {
      this.passwordError = 'Passwords do not match';
      return;
    }
    if (this.newPassword.length < 8) {
      this.passwordError = 'Password must be at least 8 characters';
      return;
    }
    this.passwordLoading = true;
    this.apiService.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.passwordSuccess = true;
        this.passwordLoading = false;
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: (err) => {
        this.passwordError = err.error?.error || 'Failed to update password';
        this.passwordLoading = false;
      }
    });
  }

  onAvatarSelected(event: globalThis.Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.avatarError = null;
    this.avatarLoading = true;
    this.apiService.uploadAvatar(file).subscribe({
      next: res => {
        this.avatarUrl = res.avatar_url;
        this.authService.setPicture(res.avatar_url);
        this.avatarLoading = false;
      },
      error: (err) => {
        this.avatarError = err.error?.error || 'Failed to upload avatar';
        this.avatarLoading = false;
      }
    });
  }

  deleteAccount(): void {
    if (!confirm('Permanently delete your account, all your events, and the ratings and comments you gave? This cannot be undone.')) return;
    this.apiService.deleteAccount().subscribe({
      next: () => {
        this.metrics.accountDeleted();
        this.authService.logout();
      },
      error: () => alert('Failed to delete account. Please try again.')
    });
  }

  viewRatingEvent(rating: RatingInfoWithEvent): void {
    // Ratings don't say which sport they are for; the run page redirects to the right one.
    this.router.navigate(['/run', rating.event_id]);
  }

  /** Sport sites send people here with a returnUrl. */
  goBack(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (returnUrl) this.site.open(safeReturnUrl(returnUrl));
    else this.router.navigate(['/']);
  }
}
