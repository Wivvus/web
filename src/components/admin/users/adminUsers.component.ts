import { Component, ElementRef, Injector, OnDestroy, OnInit, ViewChild, afterNextRender } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, NavigationEnd, NavigationSkipped, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminUsersPage } from '../../../models/admin-user.model';
import { AdminService } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { MAX_SEARCH, cleanSearch, count, pageCount, readPage } from '../../../utils/admin-list';
import { SAME_PAGE } from '../../../utils/same-page';
import { formatJoined, formatLogins } from '../../../utils/admin-user';
import { EventsLoadErrorComponent } from '../../event/loadError/eventsLoadError.component';
import { HeaderComponent } from '../../header/header.component';
import { AdminNavComponent } from '../nav/adminNav.component';

/**
 * All users, for admins. The address only holds the page: the search can be an email address, so
 * it is in the history state, which also survives a reload. "ph-no-capture" in the template keeps
 * names and email addresses out of the statistics about clicks.
 */
@Component({
  selector: 'admin-users',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminNavComponent, EventsLoadErrorComponent, HeaderComponent],
  templateUrl: './adminUsers.template.html',
  styleUrls: ['../events/adminEvents.style.less', './adminUsers.style.less']
})
export class AdminUsersComponent implements OnInit, OnDestroy {
  readonly maxSearch = MAX_SEARCH;
  readonly formatJoined = formatJoined;
  readonly formatLogins = formatLogins;
  /** What the list shows. */
  search = '';
  pageNumber = 1;
  /** What is filled in, which only counts once it is submitted. */
  searchField = '';
  page: AdminUsersPage | null = null;
  loading = false;
  failed = false;
  notice = '';
  @ViewChild('noticeElement') private noticeElement!: ElementRef<HTMLElement>;
  @ViewChild('statusElement') private statusElement!: ElementRef<HTMLElement>;
  private returnTo?: number;
  private request?: Subscription;
  private navigations: Subscription;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private api: ApiService,
    private admin: AdminService,
    private host: ElementRef<HTMLElement>,
    private injector: Injector
  ) {
    // Two searches can have the same address, so changes to the address don't show every new one.
    // By ngOnInit the navigation that opens this page has ended.
    this.navigations = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd || event instanceof NavigationSkipped) this.open();
    });
  }

  ngOnInit(): void {
    // The panel can also open after the navigation, once it knows that this is an admin.
    if (!this.request) this.open();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.navigations.unsubscribe();
  }

  /** Shows what the address and the history state say. */
  private open(): void {
    const { search, userId, message } = this.admin.usersState();
    const navigation = this.router.getCurrentNavigation();
    // Reloading the page or going back in the browser brings an old message with it.
    const isNew = !!navigation && navigation.trigger !== 'popstate';
    if (isNew && message) {
      this.notice = message;
      // What was pressed on the page before is gone.
      afterNextRender(() => this.noticeElement.nativeElement.focus(), { injector: this.injector });
    }
    this.returnTo = isNew ? userId : undefined;
    this.search = this.searchField = search ?? '';
    this.pageNumber = readPage(this.route.snapshot.queryParamMap.get('page'));
    // Don't show users as if they match another search.
    this.page = null;
    this.load();
  }

  submit(): void {
    this.notice = '';
    this.goTo(cleanSearch(this.searchField), 1);
  }

  clear(): void {
    this.focusStatus();
    this.goTo('', 1);
  }

  goToPage(page: number): void {
    this.focusStatus();
    this.goTo(this.search, page);
  }

  load(): void {
    this.loading = true;
    // A late answer must not replace that of a newer search.
    this.request?.unsubscribe();
    this.request = this.api.getAdminUsers(this.search, this.pageNumber).subscribe({
      next: page => {
        this.loading = this.failed = false;
        const last = pageCount(page);
        if (page.page > last) {
          this.goTo(this.search, last, true);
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

  get pages(): number {
    return this.page ? pageCount(this.page) : 1;
  }

  get status(): string {
    if (this.failed) return ''; // the error says so
    if (!this.page) return 'Loading…';
    const { total, page } = this.page;
    if (!total) return this.search ? 'No users match your search.' : 'There are no users yet.';
    return `${count(total, 'user')}${this.pages > 1 ? `, page ${page} of ${this.pages}` : ''}`;
  }

  /** What was pressed disappears while the list loads. */
  private focusStatus(): void {
    this.notice = '';
    this.statusElement.nativeElement.focus();
  }

  private goTo(search: string, page: number, tidying = false): void {
    const queryParams = page > 1 ? { page } : {};
    const address = this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams }));
    // The router replaces the history entry if the address stays the same, so another search needs a new one first.
    if (search !== this.search && !tidying && this.location.isCurrentPathEqualTo(address)) this.location.go(address, '', { search });
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      state: { search },
      onSameUrlNavigation: 'reload',
      ...(tidying && { replaceUrl: true, info: SAME_PAGE }),
    });
  }

  /** Continues where the admin was before opening a user. */
  private focusReturn(): void {
    const id = this.returnTo;
    this.returnTo = undefined;
    if (id === undefined) return;
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#user-${id}`)?.focus(), { injector: this.injector });
  }
}
