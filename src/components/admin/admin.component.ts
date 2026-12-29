import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { AdminService } from '../../services/admin/admin.service';
import { ApiService } from '../../services/api/api.service';
import { AuthService } from '../../services/authentication/auth.service';
import { EventsLoadErrorComponent } from '../event/loadError/eventsLoadError.component';
import { HeaderComponent } from '../header/header.component';
import { NotFoundComponent } from '../not-found/notFound.component';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';

const TITLES = { missing: 'Page not found', loading: 'Wivvus', failed: 'Wivvus', panel: 'Admin | Wivvus' };

/**
 * Shows the admin panel, whose pages are child routes, or the usual "page not found" page for
 * everyone who isn't an admin. The API checks each request itself, so this only decides what to show.
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  // The server always sends "Loading…", as it doesn't know who is logged in.
  host: { ngSkipHydration: 'true' },
  imports: [EventsLoadErrorComponent, HeaderComponent, NotFoundComponent, RouterOutlet],
  templateUrl: './admin.template.html'
})
export class AdminComponent implements OnInit {
  state: keyof typeof TITLES = 'loading';
  retrying = false;
  private destroyRef = inject(DestroyRef);
  private response = inject(SSR_RESPONSE, { optional: true });

  constructor(private authService: AuthService, private apiService: ApiService, private admin: AdminService, private title: Title) {}

  ngOnInit(): void {
    this.admin.accessEnded.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.show('missing'));
    if (this.response) {
      // For most people there is no such page, and search engines don't index a 404.
      this.response.status(404);
      this.show('loading');
    } else if (this.authService.isAuthenticated()) {
      this.show('loading');
      this.load();
    } else {
      this.show('missing');
    }
  }

  retry(): void {
    if (this.retrying) return;
    this.retrying = true;
    this.load();
  }

  private load(): void {
    this.apiService.getUserProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => this.show(profile.role === 'admin' ? 'panel' : 'missing'),
      // With a 401 the login isn't valid any more, so this is a visitor like any other.
      error: (err: HttpErrorResponse) => this.show(err.status === 401 ? 'missing' : 'failed')
    });
  }

  private show(state: keyof typeof TITLES): void {
    this.state = state;
    this.retrying = false;
    this.title.setTitle(TITLES[state]);
  }
}
