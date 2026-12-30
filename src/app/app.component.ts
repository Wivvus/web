import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../services/authentication/auth.service';
import { MetricsService } from '../services/metrics/metrics.service';
import { CookieChoiceService } from '../services/cookie-choice/cookie-choice.service';
import { CookieNoticeComponent } from '../components/cookie-notice/cookieNotice.component';
import { SiteService } from '../services/site/site.service';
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

  constructor(
    private authService: AuthService,
    private router: Router,
    private metrics: MetricsService,
    private cookieChoice: CookieChoiceService,
    private site: SiteService
  ) {}

  ngOnInit(): void {
    this.cookieChoice.choice$.subscribe(choice => {
      if (choice !== 'accepted') {
        // Without a choice, a sport site can't tell if there is an older one that wivvus.com still has to share.
        this.metrics.consentMissing(choice === 'rejected' || !this.site.sport);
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

  /** "pageshow" is for going back to a page that the browser kept. */
  @HostListener('window:focus')
  @HostListener('window:pageshow')
  @HostListener('document:visibilitychange')
  onReturn(): void {
    this.authService.refresh();
  }

  get isLoggedIn(): boolean {
    return this.authService.isAuthenticated();
  }

  get loginUnsaved(): boolean {
    return this.authService.loginUnsaved;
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
                        url.startsWith('/ride/create') ||
                        url.startsWith('/padel/create') ||
                        url.startsWith('/admin') ||
                        /\/(run|ride|padel)\/\d+\/edit/.test(url);
    this.authService.logout(isProtected ? '/' : url);
  }

}