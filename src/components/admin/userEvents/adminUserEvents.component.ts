import { Component, ElementRef, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminEvent, AdminEventsPage } from '../../../models/admin-event.model';
import { EVENT_NOUNS } from '../../../models/event.model';
import { AdminService, AdminUsersState } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { count, pageCount } from '../../../utils/admin-list';
import { formatEventDateTime } from '../../../utils/event-time';
import { EventsLoadErrorComponent } from '../../event/loadError/eventsLoadError.component';
import { SportIconComponent } from '../../event/sportIcon/sportIcon.component';

/** The events that a user organises, or those of others that they attend. */
@Component({
  selector: 'admin-user-events',
  standalone: true,
  imports: [RouterLink, EventsLoadErrorComponent, SportIconComponent],
  templateUrl: './adminUserEvents.template.html',
  styleUrl: '../events/adminEvents.style.less'
})
export class AdminUserEventsComponent implements OnInit, OnDestroy {
  @Input({ required: true }) userId!: number;
  @Input({ required: true }) role!: 'organiser' | 'attendee';
  /** For returning to the user after editing an event. */
  @Input() returnState: AdminUsersState = {};
  readonly formatDateTime = formatEventDateTime;
  page: AdminEventsPage | null = null;
  loading = false;
  failed = false;
  @ViewChild('statusElement') private statusElement!: ElementRef<HTMLElement>;
  private pageNumber = 1;
  private request?: Subscription;

  constructor(private api: ApiService, private admin: AdminService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  goToPage(page: number): void {
    this.pageNumber = page;
    this.page = null;
    // The button that was pressed disappears while the page loads.
    this.statusElement.nativeElement.focus();
    this.load();
  }

  load(): void {
    this.loading = true;
    this.request?.unsubscribe();
    this.request = this.api.getAdminUserEvents(this.userId, this.role, this.pageNumber).subscribe({
      next: page => {
        this.loading = this.failed = false;
        const last = pageCount(page);
        if (page.page > last) {
          this.pageNumber = last;
          this.load();
          return;
        }
        this.page = page;
      },
      error: (err: HttpErrorResponse) => {
        this.loading = false;
        this.failed = !this.admin.handleRefusal(err);
      }
    });
  }

  get pages(): number {
    return this.page ? pageCount(this.page) : 1;
  }

  get status(): string {
    if (this.failed) return ''; // the error says so
    if (!this.page) return 'Loading…';
    const { total, page } = this.page;
    return `${total ? count(total, 'event') : 'None'}${this.pages > 1 ? `, page ${page} of ${this.pages}` : ''}`;
  }

  kind(event: AdminEvent): string {
    return `${new Date(event.start_time) > new Date() ? 'Upcoming' : 'Past'} ${EVENT_NOUNS[event.sport]}`;
  }
}
