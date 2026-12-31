import { PlatformLocation } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { environment } from '../environments/environment.development';
import { Sport } from '../models/event.model';

/** For specs: uses the addresses of production, with these sport sites on, for the current describe block. */
export function useSites(...on: Sport[]): void {
  const { appUrl, sportSites } = environment;
  beforeEach(() => {
    environment.appUrl = 'https://wivvus.com';
    environment.sportSites = {
      run: { url: 'https://run.wivvus.com', enabled: on.includes('run') },
      ride: { url: 'https://cycle.wivvus.com', enabled: on.includes('ride') },
      padel: { url: 'https://padel.wivvus.com', enabled: on.includes('padel') },
    };
  });
  afterEach(() => Object.assign(environment, { appUrl, sportSites }));
}

/** For specs: pretends that the page is on this host. */
export function visit(hostname: string): void {
  spyOnProperty(TestBed.inject(PlatformLocation), 'hostname').and.returnValue(hostname);
}
