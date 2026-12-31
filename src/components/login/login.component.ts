import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/authentication/auth.service';
import { ApiService } from '../../services/api/api.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { SiteService } from '../../services/site/site.service';
import { safeReturnUrl } from '../../utils/return-url';

/** When someone who was logged in already was last returned to another site. */
const RETURNED_KEY = 'login_returned_at';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./login.template.html",
  styleUrl: "./login.style.less"
})
export class LoginComponent implements OnInit {

  message: string | null = null;
  googleError: string | null = null;
  emailLogin = false;
  email = '';
  password = '';
  loginError: string | null = null;
  loading = false;
  forgotMode = false;
  forgotEmail = '';
  forgotSent = false;
  forgotError: string | null = null;
  private returnUrl = '/';

  constructor(
    private authService: AuthService,
    private apiService: ApiService,
    private router: Router,
    private route: ActivatedRoute,
    private metrics: MetricsService,
    private site: SiteService
  ) {}

  ngOnInit(): void {
    this.returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    if (this.authService.isAuthenticated()) {
      this.returnUrl = this.authService.returnAddress(this.returnUrl);
      this.returnLoggedIn();
      return;
    }
    this.message = this.route.snapshot.queryParamMap.get('message');
  }

  /** For people who are logged in already, for example since before their login was shared with the sport sites. */
  private returnLoggedIn(): void {
    if (!this.returnUrl.startsWith('/')) {
      // A site that can't read the login, such as when its cookies are blocked, may send people straight back here.
      const justReturned = Date.now() - Number(sessionStorage.getItem(RETURNED_KEY)) < 30_000;
      sessionStorage.setItem(RETURNED_KEY, String(Date.now()));
      if (justReturned) {
        const message = "You're logged in here, but not on the page you came from. Please check that your browser allows its cookies.";
        this.router.navigate(['/'], { replaceUrl: true, state: { message } });
        return;
      }
    }
    this.site.open(this.returnUrl);
  }

  // Once logged in, going back must not lead to this page: it would return again, and could repeat a join.
  googleSignIn(): void {
    this.googleError = null;
    const url = this.authService.startGoogleLogin(this.returnUrl);
    if (url) {
      this.site.leave(url, { replace: true });
    } else {
      this.googleError = "We can't sign you in with Google because your browser is blocking cookies and site data. Please allow them for this site, or continue with email.";
    }
  }

  submitEmailLogin(): void {
    this.loginError = null;
    this.loading = true;
    this.authService.loginWithEmail(this.email, this.password).subscribe({
      next: (res: any) => {
        this.authService.handleLocalAuthResponse(res.token, res.user);
        this.site.open(this.authService.returnAddress(this.returnUrl));
      },
      error: (err) => {
        this.loginError = err.error?.error || 'Invalid email or password';
        this.loading = false;
      }
    });
  }

  goToRegister(): void {
    this.router.navigate(['/register'], { queryParamsHandling: 'preserve' });
  }

  openForgotPassword(): void {
    this.forgotError = null;
    this.forgotMode = true;
  }

  submitForgotPassword(): void {
    this.forgotError = null;
    this.loading = true;
    this.metrics.passwordResetRequested();
    this.apiService.forgotPassword(this.forgotEmail).subscribe({
      next: () => { this.forgotSent = true; this.loading = false; },
      error: (err) => {
        if (err.status === 400 || err.status === 429) {
          this.forgotError = err.error?.error || "We couldn't send a reset email. Check the address, or try again later.";
        } else {
          this.forgotSent = true;
        }
        this.loading = false;
      }
    });
  }
}