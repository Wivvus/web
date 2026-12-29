import { Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { cleanSearch } from '../../utils/admin-list';
import { AuthService } from '../authentication/auth.service';

/** What the list of events is told by the page that returns to it. */
export interface AdminListState {
  /** The event to continue from. */
  eventId?: number;
  /** Something to tell the admin. */
  message?: string;
}

/**
 * What the pages about users tell each other. This is in the browser's history state: the search
 * can be an email address, which must not end up in the address of a page.
 */
export interface AdminUsersState {
  /** The search and page of the list to return to. */
  search?: string;
  page?: number;
  /** The user to continue from. */
  userId?: number;
  /** Something to tell the admin. */
  message?: string;
}

/** What the pages of the admin panel share. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  /** The API says that the user isn't an admin any more. */
  readonly accessEnded = new Subject<void>();

  constructor(private router: Router, private authService: AuthService, private location: Location) {}

  /**
   * Returns to the list of events. The search and page stay in the address on all pages of the
   * panel. If the current page was opened from a user, it returns to them instead.
   */
  openList(state: AdminListState = {}): void {
    const { userId, ...list } = this.usersState();
    if (userId) {
      this.router.navigate(['/admin/user', userId], { replaceUrl: true, state: { ...list, message: state.message } });
      return;
    }
    this.router.navigate(['/admin'], { queryParamsHandling: 'preserve', replaceUrl: true, state });
  }

  /** Returns to the list of users. */
  openUsers({ page, ...state }: AdminUsersState): void {
    this.router.navigate(['/admin/users'], { queryParams: page && page > 1 ? { page } : {}, replaceUrl: true, state });
  }

  /** What the current page was told. */
  usersState(): AdminUsersState {
    const { search, page, userId, message } = (this.location.getState() ?? {}) as AdminUsersState;
    return { search: search && cleanSearch(search), page, userId, message };
  }

  /** Deals with an error that means that the user can't use the panel. Returns false for any other error. */
  handleRefusal(err: HttpErrorResponse, message = 'Your login has expired. Please log in again.'): boolean {
    if (err.status === 403) {
      this.accessEnded.next();
    } else if (err.status === 401) {
      this.logInAgain(message);
    } else {
      return false;
    }
    return true;
  }

  /** Logs in again and returns to the current page. */
  logInAgain(message: string): void {
    // The login page sends away anyone who still has a token.
    this.authService.logout(`/login?returnUrl=${encodeURIComponent(this.router.url)}&message=${encodeURIComponent(message)}`);
  }
}
