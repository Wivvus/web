import { Component, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/authentication/auth.service';
import { SiteService } from '../../services/site/site.service';

@Component({
  selector: 'app-auth-google-callback',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div style="display:flex;align-items:center;justify-content:center;min-height:calc(100vh - var(--footer-height));font-family:system-ui,sans-serif;color:#555;">
      <p>{{ message }}</p>
    </div>
  `
})
export class AuthGoogleCallbackComponent implements OnInit {
  message = 'Signing in…';
  private platformId = inject(PLATFORM_ID);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private site: SiteService
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const params = this.route.snapshot.queryParamMap;
    const code = params.get('code');
    const returnUrl = this.authService.finishGoogleLogin(params.get('state'));

    if (returnUrl === null) {
      // Someone else's sign-in, an old one, or one that was started in another browser.
      this.router.navigate(['/login'], { queryParams: { message: 'Please sign in again.' }, replaceUrl: true });
      return;
    }
    if (params.has('error') || !code) {
      this.router.navigate(['/login'], { queryParams: { returnUrl }, replaceUrl: true });
      return;
    }

    const redirectUri = `${window.location.origin}/auth/google/callback`;
    this.authService.loginWithGoogleCode(code, redirectUri).subscribe({
      next: (res: any) => {
        this.authService.handleGoogleAuthResponse(res.token, res.user);
        this.site.open(this.authService.returnAddress(returnUrl));
      },
      error: (err) => {
        const detail = err?.error?.error || err?.message || err?.status || 'unknown';
        this.message = `Sign-in failed (${detail}). Redirecting…`;
        setTimeout(() => this.router.navigate(['/login'], { queryParams: { returnUrl }, replaceUrl: true }), 3000);
      }
    });
  }
}
