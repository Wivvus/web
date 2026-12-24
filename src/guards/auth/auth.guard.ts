import { PLATFORM_ID, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../../services/authentication/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  // The server doesn't know who is logged in, so it leaves the page to the browser.
  if (isPlatformServer(inject(PLATFORM_ID))) return false;

  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    console.log("user is logged in")
    return true;
  }

  const message = route.data?.['message'];
  router.navigate(['/login'], {
    queryParams: { returnUrl: state.url, ...(message ? { message } : {}) }
  });
  return false;
};