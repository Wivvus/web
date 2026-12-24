import { Component, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink, RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../services/authentication/auth.service';
import { MetricsService } from '../services/metrics/metrics.service';
import { CookieChoiceService } from '../services/cookie-choice/cookie-choice.service';
import { CookieNoticeComponent } from '../components/cookie-notice/cookieNotice.component';
import { SAME_PAGE } from '../utils/same-page';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, CommonModule, CookieNoticeComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.less'
})
export class AppComponent implements OnInit {
  title = 'my-app';
  private platformId = inject(PLATFORM_ID);

  constructor(
    private authService: AuthService,
    private router: Router,
    private metrics: MetricsService,
    private cookieChoice: CookieChoiceService
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId) && window.location.hostname === 'run.wivvus.com') {
      const id = window.location.pathname.replace(/^\//, '');
      window.location.replace(`https://wivvus.com/run/${id}`);
      return;
    }

    this.cookieChoice.choice$.subscribe(choice => {
      if (choice !== 'accepted') {
        this.metrics.consentMissing();
        return;
      }
      this.metrics.consentGiven(this.authService.getUser());
      // Counts the page that was already open. When a page loads, the navigation below does.
      if (this.router.navigated) this.metrics.pageViewed(this.router.url);
    });
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd && this.router.getCurrentNavigation()?.extras.info !== SAME_PAGE)
    ).subscribe(e => {
      this.metrics.pageViewed((e as NavigationEnd).urlAfterRedirects);
    });
  }

  get isLoggedIn(): boolean {
    return this.authService.isAuthenticated();
  }

  get isLoginPage(): boolean {
    const url = this.router.url;
    return url.startsWith('/login') || url.startsWith('/register') || url.startsWith('/set-password');
  }

  goToLogin(): void {
    this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
  }

  logout(): void {
    const url = this.router.url;
    const isProtected = url.startsWith('/dashboard') ||
                        url.startsWith('/run/create') ||
                        /\/run\/\d+\/edit/.test(url);
    this.authService.logout(isProtected ? '/' : url);
  }

}