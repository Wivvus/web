import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/authentication/auth.service';
import { SiteService } from '../../services/site/site.service';
import { safeReturnUrl } from '../../utils/return-url';

@Component({
  selector: 'app-set-password',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './setPassword.template.html',
  styleUrl: './setPassword.style.less'
})
export class SetPasswordComponent implements OnInit {
  token = '';
  password = '';
  confirm = '';
  error: string | null = null;
  loading = false;
  isReset = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private site: SiteService
  ) {}

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    this.isReset = this.route.snapshot.queryParamMap.get('reset') === 'true';
    if (!this.token) {
      this.router.navigate(['/']);
    }
  }

  onSubmit(): void {
    if (this.password !== this.confirm) {
      this.error = 'Passwords do not match';
      return;
    }
    if (this.password.length < 8) {
      this.error = 'Password must be at least 8 characters';
      return;
    }

    this.error = null;
    this.loading = true;

    this.authService.setPassword(this.token, this.password).subscribe({
      next: (res: any) => {
        this.authService.handleLocalAuthResponse(res.token, res.user);
        this.site.open(this.authService.returnAddress(safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'))));
      },
      error: (err) => {
        this.error = err.error?.error || 'Invalid or expired link. Please register again.';
        this.loading = false;
      }
    });
  }
}
