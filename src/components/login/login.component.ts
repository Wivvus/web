import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/authentication/auth.service';
import { ApiService } from '../../services/api/api.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { safeReturnUrl } from '../../utils/return-url';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./login.template.html",
  styleUrl: "./login.style.less"
})
export class LoginComponent implements OnInit {

  message: string | null = null;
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
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      // Going back to this page after logging in must not break "forward".
      this.router.navigate(['/'], { replaceUrl: true });
      return;
    }
    this.message = this.route.snapshot.queryParamMap.get('message');
    this.returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
  }

  googleSignIn(): void {
    const url = this.authService.startGoogleLogin(this.returnUrl);
    if (url) {
      window.location.href = url;
    } else {
      this.message = "We can't sign you in with Google because your browser is blocking cookies and site data. Please allow them for this site.";
    }
  }

  submitEmailLogin(): void {
    this.loginError = null;
    this.loading = true;
    this.authService.loginWithEmail(this.email, this.password).subscribe({
      next: (res: any) => {
        this.authService.handleLocalAuthResponse(res.token, res.user);
        this.router.navigateByUrl(this.returnUrl);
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