import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminUserDetails } from '../../../models/admin-user.model';
import { AdminService, AdminUsersState } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { count } from '../../../utils/admin-list';
import { formatJoined, formatLogins } from '../../../utils/admin-user';
import { EventsLoadErrorComponent } from '../../event/loadError/eventsLoadError.component';
import { HeaderComponent } from '../../header/header.component';
import { AdminNavComponent } from '../nav/adminNav.component';
import { AdminUserEventsComponent } from '../userEvents/adminUserEvents.component';

/** A user, for admins. As in the list of users, clicks here are left out of the statistics. */
@Component({
  selector: 'admin-user',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminNavComponent, AdminUserEventsComponent, EventsLoadErrorComponent, HeaderComponent],
  templateUrl: './adminUser.template.html',
  styleUrls: ['../events/adminEvents.style.less', './adminUser.style.less']
})
export class AdminUserComponent implements OnInit, OnDestroy {
  readonly formatJoined = formatJoined;
  readonly formatLogins = formatLogins;
  user: AdminUserDetails | null = null;
  loading = false;
  failed = false;
  nameField = '';
  nameError = '';
  saving = false;
  deleting = false;
  notice = '';
  /** The list to return to. */
  readonly list: AdminUsersState;
  /** For the pages that return here. */
  readonly returnState: AdminUsersState;
  @ViewChild('nameElement') private nameElement!: ElementRef<HTMLElement>;
  @ViewChild('noticeElement') private noticeElement!: ElementRef<HTMLElement>;
  private readonly id: number;
  private request?: Subscription;
  private destroyed = false;

  constructor(route: ActivatedRoute, private router: Router, private api: ApiService, private admin: AdminService) {
    this.id = Number(route.snapshot.paramMap.get('id'));
    const { search, page, message } = this.admin.usersState();
    this.list = { search, page };
    this.returnState = { search, page, userId: this.id };
    // Reloading the page or going back in the browser brings an old message with it.
    const navigation = this.router.getCurrentNavigation();
    if (navigation && navigation.trigger !== 'popstate') this.notice = message ?? '';
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.request?.unsubscribe();
  }

  load(): void {
    this.loading = true;
    this.request?.unsubscribe();
    this.request = this.api.getAdminUser(this.id).subscribe({
      next: user => {
        this.loading = this.failed = false;
        this.user = user;
        this.nameField = user.name;
      },
      error: (err: HttpErrorResponse) => {
        this.loading = false;
        if (isGone(err)) {
          this.admin.openUsers({ ...this.list, message: "We couldn't find that user." });
          return;
        }
        this.failed = !this.admin.handleRefusal(err);
      }
    });
  }

  rename(): void {
    const user = this.user;
    if (!user || this.saving || this.deleting) return;
    this.saving = true;
    this.nameError = this.notice = '';
    this.api.renameUserAsAdmin(user.id, this.nameField).subscribe({
      next: ({ name }) => {
        this.saving = false;
        this.nameField = name;
        const message = name === user.name ? 'The name is the same as before.' : `The name is now “${name}”.`;
        this.user = { ...user, name };
        this.tell(message);
      },
      error: (err: HttpErrorResponse) => {
        this.saving = false;
        if (this.destroyed) return;
        if (isGone(err)) {
          this.leave(`“${nameOf(user)}” has been deleted.`);
        } else if (!this.admin.handleRefusal(err, 'Your login has expired, so your changes were not saved. Please log in again.')) {
          this.nameError = (err.status === 400 && err.error?.error) || 'Sorry, something went wrong while saving the name. Please try again.';
          // The button that was pressed was disabled meanwhile, which loses the focus.
          this.nameElement.nativeElement.focus();
        }
      }
    });
  }

  delete(): void {
    const user = this.user;
    if (!user || this.saving || this.deleting || !confirm(deleteQuestion(user))) return;
    this.deleting = true;
    this.notice = '';
    this.api.deleteUserAsAdmin(user.id).subscribe({
      next: ({ emails }) => {
        const emailed = emails ? ` ${count(emails, 'email')} about cancelled events will be sent.` : '';
        this.leave(`“${nameOf(user)}” was deleted.${emailed}`);
      },
      error: (err: HttpErrorResponse) => {
        this.deleting = false;
        if (this.destroyed) return;
        if (isGone(err)) {
          this.leave(`“${nameOf(user)}” had already been deleted.`);
        } else if (!this.admin.handleRefusal(err)) {
          // It may have worked, if only the answer was lost.
          this.tell(`Sorry, something went wrong while deleting “${nameOf(user)}”. Please try again.`);
        }
      }
    });
  }

  private leave(message: string): void {
    if (!this.destroyed) this.admin.openUsers({ ...this.list, message });
  }

  private tell(message: string): void {
    if (this.destroyed) return;
    this.notice = message;
    this.noticeElement.nativeElement.focus();
  }
}

/** An API from before this page exists answers with a 404 too. */
function isGone(err: HttpErrorResponse): boolean {
  return err.status === 404 && err.error?.error === 'user not found';
}

function nameOf({ name, email }: AdminUserDetails): string {
  return name || email;
}

/**
 * The API keeps their events, with the attendance and ratings, but nothing shows or counts them
 * any more. Their own attendance and the GPX routes are really deleted. Ratings stay visible.
 */
function deleteQuestion(user: AdminUserDetails): string {
  const { organising, organising_upcoming: upcoming, organising_attendees: attendees, attending, ratings_given: ratings } = user;
  const signUps = attendees ? `, with ${count(attendees, 'sign-up')} from other people` : '';
  const removed = [
    organising && `${count(organising, 'event')} they organise${signUps}, and any ratings and uploaded GPX routes`,
    attending && `their attendance at ${count(attending, 'event')} of other people`,
  ].filter(Boolean);
  return [
    `Delete the account of “${nameOf(user)}”${user.name && user.email ? ` (${user.email})` : ''}?`,
    removed.length ? `This also removes from Wivvus:\n${removed.map(what => `- ${what}`).join('\n')}` : '',
    ratings ? `${count(ratings, 'rating')} they gave to events of other people will stay visible, with their name, picture and any comment.` : '',
    upcoming
      ? `They and everyone else attending their ${count(upcoming, 'upcoming event')} will get an email saying that the event is cancelled.`
      : 'They have no upcoming events, so nobody will get an email.',
    'They can sign up again with the same email address.',
    'This cannot be undone.',
  ].filter(Boolean).join('\n\n');
}
