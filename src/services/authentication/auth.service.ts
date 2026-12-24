import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpBackend } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../environments/environment.development';
import { MetricsService } from '../metrics/metrics.service';
import { safeReturnUrl } from '../../utils/return-url';

// Declare Google Identity Services global variable
declare const google: any;

export interface UserInfo {
  email: string;
  name: string;
  picture: string;
  sub: string;
  db_id?: number;
  provider?: 'google' | 'local';
}

/** Where a sign-in with Google that is under way will return to, and the state that identifies it. */
const GOOGLE_LOGIN_KEY = 'google_login';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  private tokenSubject!: BehaviorSubject<string | null>;
  private userSubject!: BehaviorSubject<UserInfo | null>;

  public token$!: Observable<string | null>;
  public user$!: Observable<UserInfo | null>;

  private http: HttpClient;

  constructor(private router: Router, httpBackend: HttpBackend, private metrics: MetricsService) {
    this.http = new HttpClient(httpBackend);
    const isBrowser = isPlatformBrowser(this.platformId);
    this.tokenSubject = new BehaviorSubject<string | null>(isBrowser ? this.getStoredToken() : null);
    this.userSubject = new BehaviorSubject<UserInfo | null>(isBrowser ? this.getStoredUser() : null);
    this.token$ = this.tokenSubject.asObservable();
    this.user$ = this.userSubject.asObservable();
  }

  /**
   * Start signing in with Google and return its OAuth2 redirect URL (authorization code flow).
   * Works in all browsers including Telegram's in-app WebView.
   *
   * The return address stays in this browser. Google only gets a random state, which proves on
   * the way back that the sign-in was started here. This is in localStorage because in-app
   * browsers can lose sessionStorage while the person is in another app to confirm the sign-in.
   * Returns null if the browser doesn't store it, as the way back would then be refused.
   */
  public startGoogleLogin(returnUrl: string): string | null {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem(GOOGLE_LOGIN_KEY, JSON.stringify({ state, returnUrl }));
    } catch {
      return null;
    }
    const origin = isPlatformBrowser(this.platformId) ? window.location.origin : environment.apiUrl;
    const redirectUri = `${origin}/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: environment.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /** Where to go after signing in with Google, or null if this browser didn't start this sign-in. Works once. */
  public finishGoogleLogin(state: string | null): string | null {
    try {
      const started = JSON.parse(localStorage.getItem(GOOGLE_LOGIN_KEY) ?? 'null');
      if (!state || started?.state !== state) return null;
      localStorage.removeItem(GOOGLE_LOGIN_KEY);
      return safeReturnUrl(started.returnUrl);
    } catch {
      return null;
    }
  }

  public loginWithGoogleCode(code: string, redirectUri: string): Observable<any> {
    return this.http.post<{ token: string, user: { id: number, name: string, email: string, avatar_url: string } }>(
      `${environment.apiUrl}/auth/google/code`,
      { code, redirect_uri: redirectUri }
    );
  }

  public handleGoogleAuthResponse(token: string, user: { id: number, name: string, email: string, avatar_url: string }): void {
    this.handleLocalAuthResponse(token, user);
    this.setProvider('google');
  }

  /**
   * Decode JWT token (client-side only - validation happens on backend)
   */
  private decodeJWT(token: string): any {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (error) {
      console.error('Error decoding JWT:', error);
      return {};
    }
  }

  private setToken(token: string): void {
    if (isPlatformBrowser(this.platformId)) localStorage.setItem('id_token', token);
    this.tokenSubject.next(token);
  }

  public setUser(user: UserInfo): void {
    if (isPlatformBrowser(this.platformId)) localStorage.setItem('user_info', JSON.stringify(user));
    this.userSubject.next(user);
  }

  private getStoredToken(): string | null {
    return localStorage.getItem('id_token');
  }

  private getStoredUser(): UserInfo | null {
    const userStr = localStorage.getItem('user_info');
    return userStr ? JSON.parse(userStr) : null;
  }

  public getToken(): string | null {
    return this.tokenSubject.value;
  }

  public getUser(): UserInfo | null {
    return this.userSubject.value;
  }

  public isAuthenticated(): boolean {
    const token = this.tokenSubject.value;
    if (!token) return false;
    try {
      const payload = this.decodeJWT(token);
      const expired = payload.exp && payload.exp < Math.floor(Date.now() / 1000);
      if (expired) {
        this.logout();
        return false;
      }
    } catch {
      return false;
    }
    return true;
  }

  public registerWithEmail(email: string, name: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/auth/register`, { email, name });
  }

  public setPassword(token: string, password: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/auth/set-password`, { token, password });
  }

  public loginWithEmail(email: string, password: string): Observable<any> {
    return this.http.post<{ token: string, user: { id: number, name: string, email: string, avatar_url: string } }>(
      `${environment.apiUrl}/auth/login`, { email, password }
    );
  }

  public handleLocalAuthResponse(token: string, user: { id: number, name: string, email: string, avatar_url: string }): void {
    const userInfo: UserInfo = {
      email: user.email,
      name: user.name,
      picture: user.avatar_url || '',
      sub: String(user.id),
      db_id: user.id,
      provider: 'local'
    };
    this.setToken(token);
    this.setProvider('local');
    this.setUser(userInfo);
    this.metrics.identify(String(user.id), { email: user.email, name: user.name });
    this.metrics.loginCompleted('email');
  }

  public getProvider(): string {
    if (!isPlatformBrowser(this.platformId)) return 'google';
    return localStorage.getItem('auth_provider') || 'google';
  }

  private setProvider(provider: string): void {
    if (isPlatformBrowser(this.platformId)) localStorage.setItem('auth_provider', provider);
  }

  public logout(returnUrl: string = '/'): void {
    this.metrics.reset();
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('id_token');
      localStorage.removeItem('user_info');
      localStorage.removeItem('auth_provider');
    }
    this.tokenSubject.next(null);
    this.userSubject.next(null);

    if (typeof google !== 'undefined') {
      google.accounts.id.disableAutoSelect();
    }

    this.router.navigateByUrl(returnUrl);
  }
}
