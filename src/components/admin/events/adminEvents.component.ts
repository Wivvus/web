import { Component, ElementRef, Injector, OnDestroy, OnInit, ViewChild, afterNextRender } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminEvent, AdminEventFilters, AdminEventsPage } from '../../../models/admin-event.model';
import { EVENT_NOUNS, SPORTS, SPORT_CHOICES } from '../../../models/event.model';
import { AdminListState, AdminService } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { EventsLoadErrorComponent } from '../../event/loadError/eventsLoadError.component';
import { HeaderComponent } from '../../header/header.component';
import { SPORT_ICONS, SportIconComponent } from '../../event/sportIcon/sportIcon.component';
import { AdminNavComponent } from '../nav/adminNav.component';
import { formatEventDateTime } from '../../../utils/event-time';
import { MAX_SEARCH, cleanSearch, count, pageCount, readPage } from '../../../utils/admin-list';
import { parseSportFilter } from '../../../utils/sport-filter';
import { SAME_PAGE } from '../../../utils/same-page';

/** The events of all sports, for admins. The address holds the search and page. */
@Component({
  selector: 'admin-events',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminNavComponent, EventsLoadErrorComponent, HeaderComponent, SportIconComponent],
  templateUrl: './adminEvents.template.html',
  styleUrl: './adminEvents.style.less'
})
export class AdminEventsComponent implements OnInit, OnDestroy {
  readonly maxSearch = MAX_SEARCH;
  readonly icons = SPORT_ICONS;
  readonly sports = SPORTS;
  readonly sportNames = SPORT_CHOICES;
  readonly formatDateTime = formatEventDateTime;
  /** What the list shows, from the address. */
  filters: AdminEventFilters = readFilters();
  /** What is filled in, which only counts once it is submitted. */
  form = this.filters;
  page: AdminEventsPage | null = null;
  loading = false;
  failed = false;
  /** The event that is being deleted. */
  deletingId: number | null = null;
  notice = '';
  @ViewChild('noticeElement') private noticeElement!: ElementRef<HTMLElement>;
  @ViewChild('statusElement') private statusElement!: ElementRef<HTMLElement>;
  private returnTo?: number;
  private request?: Subscription;
  private addressChanges?: Subscription;
  private destroyed = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private admin: AdminService,
    private host: ElementRef<HTMLElement>,
    private injector: Injector
  ) {
    // By ngOnInit the navigation has ended.
    const navigation = this.router.getCurrentNavigation();
    const state: AdminListState = navigation?.extras.state ?? {};
    this.returnTo = state.eventId;
    // Going back in the browser brings an old message with it.
    this.notice = navigation?.trigger === 'popstate' ? '' : state.message ?? '';
  }

  ngOnInit(): void {
    this.addressChanges = this.route.queryParamMap.subscribe(params => {
      this.filters = readFilters(params);
      this.form = { ...this.filters };
      // Don't show events as if they match another search.
      this.page = null;
      this.load();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.request?.unsubscribe();
    this.addressChanges?.unsubscribe();
  }

  search(): void {
    this.notice = '';
    const params = addressOf({ ...this.form, search: this.form.search.trim(), page: 1 });
    // The router ignores a navigation to the current address, but the events may have changed.
    this.router.navigate([], { relativeTo: this.route, queryParams: params }).then(changed => {
      if (changed === null && !this.destroyed) this.load();
    });
  }

  load(): void {
    this.loading = true;
    // A late answer must not replace that of a newer search.
    this.request?.unsubscribe();
    this.request = this.api.getAdminEvents(this.filters).subscribe({
      next: page => {
        this.loading = this.failed = false;
        const last = pageCount(page);
        if (page.page > last) {
          this.goToPage(last);
          return;
        }
        this.page = page;
        this.focusReturn();
      },
      error: (err: HttpErrorResponse) => {
        this.loading = false;
        this.page = null;
        this.failed = !this.admin.handleRefusal(err);
      }
    });
  }

  get filtered(): boolean {
    const { search, sport, from, to } = this.filters;
    return !!(search || from || to) || sport !== 'all';
  }

  get pages(): number {
    return this.page ? pageCount(this.page) : 1;
  }

  get status(): string {
    if (this.failed) return ''; // the error says so
    if (!this.page) return 'Loading…';
    const { total, page } = this.page;
    if (!total) return this.filtered ? 'No events match your search.' : 'There are no events yet.';
    return `${count(total, 'event')}${this.pages > 1 ? `, page ${page} of ${this.pages}` : ''}`;
  }

  /** The link to another page disappears while it loads. */
  focusStatus(): void {
    this.notice = '';
    this.statusElement.nativeElement.focus();
  }

  delete(event: AdminEvent): void {
    if (this.deletingId !== null || !confirm(this.deleteQuestion(event))) return;
    this.deletingId = event.id;
    this.notice = '';
    this.api.deleteEventAsAdmin(event.id, event.sport).subscribe({
      next: ({ emails }) => {
        const emailed = emails ? ` ${count(emails, 'person', 'people')} will get an email about it.` : '';
        this.afterDeletion(event, `“${event.name}” was deleted.${emailed}`);
      },
      error: (err: HttpErrorResponse) => {
        if (this.destroyed) return;
        if (err.status === 404 && err.error?.error === 'event not found') {
          this.afterDeletion(event, `“${event.name}” had already been deleted.`);
          return;
        }
        this.deletingId = null;
        if (this.admin.handleRefusal(err)) return;
        // It may have worked, if only the answer was lost.
        this.tell(`Sorry, something went wrong while deleting “${event.name}”. Please try again.`);
      }
    });
  }

  private afterDeletion(event: AdminEvent, message: string): void {
    if (this.destroyed) return;
    this.deletingId = null;
    if (this.page) this.page = { ...this.page, events: this.page.events.filter(({ id }) => id !== event.id), total: this.page.total - 1 };
    this.tell(message);
    this.load();
  }

  /** The API keeps the attendance and ratings, but nothing shows or counts them any more. The route is really deleted. */
  private deleteQuestion(event: AdminEvent): string {
    const removed = [
      event.attendee_count && `the attendance of ${count(event.attendee_count, 'person', 'people')}`,
      event.rating_count && `${count(event.rating_count, 'rating')}, which won't count for the organiser any more`,
      event.has_route && 'its uploaded GPX route',
    ].filter(Boolean);
    const upcoming = new Date(event.start_time) > new Date();
    return [
      `Delete the ${EVENT_NOUNS[event.sport]} “${event.name}” on ${formatEventDateTime(event)}?`,
      removed.length ? `This also removes from Wivvus:\n${removed.map(what => `- ${what}`).join('\n')}` : '',
      upcoming ? 'The organiser and everyone attending will get an email saying that it is cancelled.' : 'It has already started, so nobody will get an email.',
      'This cannot be undone.',
    ].filter(Boolean).join('\n\n');
  }

  private tell(message: string): void {
    this.notice = message;
    // The button that was pressed may be gone.
    this.noticeElement.nativeElement.focus();
  }

  private goToPage(page: number): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: addressOf({ ...this.filters, page }), replaceUrl: true, info: SAME_PAGE });
  }

  /** Continues where the admin was before editing an event. */
  private focusReturn(): void {
    const id = this.returnTo;
    this.returnTo = undefined;
    if (id === undefined) return;
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#event-${id}`)?.focus(), { injector: this.injector });
  }
}

/** Anyone can type an address, so values that the API would refuse are left out. */
function readFilters(params?: ParamMap): AdminEventFilters {
  return {
    search: cleanSearch(params?.get('q') ?? ''),
    sport: parseSportFilter(params?.get('sport') ?? null),
    from: readDate(params?.get('from')),
    to: readDate(params?.get('to')),
    page: readPage(params?.get('page')),
  };
}

function readDate(value: string | null | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T00:00:00Z`);
  // Some browsers read 31 February as 3 March.
  return !isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
}

function addressOf({ search, sport, from, to, page }: AdminEventFilters): Params {
  return {
    ...(search && { q: search }),
    ...(sport !== 'all' && { sport }),
    ...(from && { from }),
    ...(to && { to }),
    ...(page > 1 && { page }),
  };
}
