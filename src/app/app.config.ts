import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { RouteReuseStrategy, provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { ParamsRouteReuseStrategy } from './params-route-reuse.strategy';
import { authInterceptor } from '../interceptors/auth/auth.interceptor';
import { metricsInterceptor } from '../interceptors/metrics/metrics.interceptor';
import { provideClientHydration } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    { provide: RouteReuseStrategy, useExisting: ParamsRouteReuseStrategy },
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, metricsInterceptor])), provideClientHydration()
  ]
};