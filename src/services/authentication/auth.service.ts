import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpBackend } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment.development';
import { MetricsService } from '../metrics/metrics.service';
import { SiteService } from '../site/site.service';
import { Login, UserInfo, currentLogin, loadLogin, now, removeLogin, saveLogin } from './login-storage';
import { safeReturnUrl } from '../../utils/return-url';
import { mainUrlFor, sportOfHost } from '../../utils/sites';

// Declare Google Identity Services global variable
declare const google: any;

/** Where a sign-in with Google that is under way will return to, and the state that identifies it. */
const GOOGLE_LOGIN_KEY = 'google_login';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  /** Always null on the server, which doesn't know who is logged in. */
  private login: Login | null = isPlatformBrowser(this.platformId) ? loadLogin() : null;
  private http: HttpClient;

  constructor(private router: Router, httpBackend: HttpBackend, private metrics: MetricsService, private site: SiteService) {
    this.http = new HttpClient(httpBackend);
  }

  /**
   * Start signing in with Google and return its OAuth2 redirect URL (authorization code flow).
   * Works in all browsers including Telegram's in-app WebView.
   *
   * The return address stays in this browser. Google only gets a random state, which proves on
   * the way back that the sign-in was started here. This is in localStorage because in-app
   * browsers can lose sessionStorage while the person is in another app to confirm the sign-in.
   *
   * Returns null if the browser doesn't allow that.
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
    this.handleLocalAuthResponse(token, user, 'google');
  }

  public setPicture(picture: string): void {
    // Not if the person has logged out in another tab since.
    const login = currentLogin(this.login);
    if (login && login.user.sub === this.login?.user.sub) this.login = saveLogin({ token: login.token, provider: login.provider, picture });
  }

  public getToken(): string | null {
    return this.login?.token ?? null;
  }

  public getUser(): UserInfo | null {
    return this.login?.user ?? null;
  }

  public isAuthenticated(): boolean {
    if (!this.login) return false;
    if (this.login.expires > now()) return true;
    // Another tab may have logged in again since.
    this.login = currentLogin(this.login);
    if (!this.login) this.logout();
    return !!this.login;
  }

  /** Whether the login ends with this page, as the browser doesn't store it. */
  public get loginUnsaved(): boolean {
    return this.login?.savedIn === null;
  }

  /**
   * Where to go after logging in, for an address from safeReturnUrl. If the login isn't in the
   * cookie, the sport sites don't know about it, so their pages open on the main site instead.
   */
  public returnAddress(returnUrl: string): string {
    if (!this.login || this.login.savedIn === 'cookie' || returnUrl.startsWith('/')) return returnUrl;
    const { hostname, pathname, search } = new URL(returnUrl);
    const sport = sportOfHost(hostname);
    return sport ? mainUrlFor(sport, pathname + search) : returnUrl;
  }

  /** Catches up with a login, logout or change of account in another tab or on another of our sites. */
  public refresh(): void {
    const before = this.login;
    const after = currentLogin(before);
    if (before?.token === after?.token && before?.user.picture === after?.user.picture) return;
    this.login = after;
    if (before?.user.sub === after?.user.sub) return;
    this.metrics.syncIdentity(this.getUser());
    // The page was loaded for someone else. Forms are left alone, to not lose what was typed;
    // the API still checks who sends them.
    if (!/\/(create|edit|review)\b/.test(this.router.url)) this.site.reload();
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

  public handleLocalAuthResponse(token: string, user: { id: number, name: string, email: string, avatar_url: string }, provider = 'local'): void {
    this.login = saveLogin({ token, provider, picture: user.avatar_url || '' });
    this.metrics.identify(String(user.id), { email: user.email, name: user.name });
    this.metrics.loginCompleted('email');
  }

  public getProvider(): string {
    return this.login?.provider ?? 'google';
  }

  public logout(returnUrl: string = '/'): void {
    if (isPlatformBrowser(this.platformId)) removeLogin();
    this.login = null;

    if (typeof google !== 'undefined') {
      google.accounts.id.disableAutoSelect();
    }

    this.router.navigateByUrl(returnUrl);
    // Last, as PostHog throws an error if the browser blocks all storage.
    this.metrics.reset();
  }
}
