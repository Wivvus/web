import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { EVENT_NOUNS, Event, Sport } from '../../../models/event.model';
import { useSites, visit } from '../../../utils/sites.testing';
import { EventsListComponent } from './eventsList.component';

describe('EventsListComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let harness: RouterTestingHarness;
  let page: EventsListComponent;
  let responses: Subject<Event[]>[];

  const event = (id: number, sport: Sport): Event => ({ ...new Event(), id, sport, name: `${sport} ${id}` });
  const texts = (selector: string) =>
    Array.from(harness.routeNativeElement!.querySelectorAll(selector)).map(e => e.textContent!.trim());
  const tab = (name: string) =>
    Array.from(harness.routeNativeElement!.querySelectorAll<HTMLAnchorElement>('.sport-tab')).find(a => a.textContent!.trim() === name)!;

  async function open(url: string): Promise<void> {
    harness = await RouterTestingHarness.create();
    page = await harness.navigateByUrl(url, EventsListComponent);
  }

  async function select(name: string): Promise<void> {
    tab(name).click();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function respond(...events: Event[]): void {
    responses[responses.length - 1].next(events);
    harness.detectChanges();
  }

  beforeEach(() => {
    responses = [];
    api = jasmine.createSpyObj('ApiService', ['getEvents']);
    api.getEvents.and.callFake(() => {
      responses.push(new Subject<Event[]>());
      return responses[responses.length - 1];
    });
    metrics = jasmine.createSpyObj('MetricsService', ['filterUsed', 'viewSwitched']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: EventsListComponent }]),
        { provide: ApiService, useValue: api },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
      ],
    });
  });

  for (const [url, sport, current] of [
    ['/', 'all', 'All'], ['/?sport=run', 'run', 'Runs'], ['/?sport=ride', 'ride', 'Rides'], ['/?sport=padel', 'padel', 'Padel'], ['/?sport=swim', 'all', 'All'],
  ] as const) {
    it(`selects ${current} for ${url}`, async () => {
      await open(url);
      expect(api.getEvents).toHaveBeenCalledOnceWith(undefined, {}, sport);
      expect(texts('[aria-current="page"]')).toEqual([current]);
    });
  }

  it('changes the URL and list with the tabs, keeping other parameters and the view', async () => {
    await open('/?ref=mail');
    page.switchView('map');
    await select('Rides');
    expect(TestBed.inject(Router).url).toBe('/?ref=mail&sport=ride');
    expect(api.getEvents.calls.mostRecent().args).toEqual([undefined, {}, 'ride']);
    expect(page.view).toBe('map');
    await select('All');
    expect(TestBed.inject(Router).url).toBe('/?ref=mail');
    expect(page.sport).toBe('all');
    await select('Padel');
    expect(TestBed.inject(Router).url).toBe('/?ref=mail&sport=padel');
    expect(texts('.sport-tab')).toEqual(['All', 'Runs', 'Rides', 'Padel']);
  });

  it('only sends the level on the padel tab, where the length does not count, and remembers both', async () => {
    const lastFilters = () => api.getEvents.calls.mostRecent().args[1];
    await open('/?sport=padel');
    page.onFiltersChange({ level: 3.5, minLength: 5, dateFrom: '2099-01-01' });
    expect(lastFilters()).toEqual({ level: 3.5, dateFrom: '2099-01-01' });
    expect(metrics.filterUsed).toHaveBeenCalledOnceWith({ level: 3.5, dateFrom: '2099-01-01' }, 'padel');
    respond();
    expect(texts('.empty-state')).toEqual(['No padel events match your filters.']);
    for (const name of ['All', 'Runs', 'Rides']) {
      await select(name);
      expect(lastFilters()).toEqual({ minLength: 5, dateFrom: '2099-01-01' });
    }
    page.switchView('map');
    await select('Padel');
    expect(lastFilters()).toEqual({ level: 3.5, dateFrom: '2099-01-01' });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('#filter-level')!.value).toMatch(/^3[.,]5$/);
  });

  it('shows padel events with their icon and a link to their page', async () => {
    await open('/');
    respond(event(1, 'run'), event(2, 'padel'));
    expect(texts('.event-name')).toEqual(['run 1', 'padel 2']);
    const card = harness.routeNativeElement!.querySelectorAll('.event-card')[1];
    expect(card.getAttribute('href')).toBe('/padel/2');
    expect(card.querySelector('svg')!.getAttribute('aria-label')).toBe('Padel');
    expect(Array.from(card.querySelectorAll('.meta-chip')).map(chip => chip.textContent)).toEqual(['0 attending']);
  });

  it('never shows events of another sport on a tab', async () => {
    await open('/');
    respond(event(1, 'run'), event(2, 'ride'));
    await select('Runs');
    expect(texts('.event-name')).toEqual(['run 1']);
    await select('Rides');
    expect(texts('.event-name')).toEqual([]);
    expect(texts('.empty-state')).toEqual([]);
    responses[1].next([event(1, 'run')]);
    respond(event(2, 'ride'));
    expect(texts('.event-name')).toEqual(['ride 2']);
    respond();
    expect(texts('.empty-state').length).toBe(1);
    respond(event(2, 'ride'));
    await select('Padel');
    expect(texts('.event-name')).toEqual([]);
  });

  it('only applies filters on the tabs that offer them, and remembers them', async () => {
    await open('/?sport=run');
    page.onFiltersChange({ minLength: 5, maxPace: 6 });
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual({ minLength: 5, maxPace: 6 });
    expect(metrics.filterUsed).toHaveBeenCalledOnceWith({ minLength: 5, maxPace: 6 }, 'run');
    await select('Rides');
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual({ minLength: 5 });
    await select('Runs');
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual({ minLength: 5, maxPace: 6 });
  });

  it('shows the same filters after switching between list and map', async () => {
    await open('/?sport=run');
    page.onFiltersChange({ maxPace: 6 });
    page.switchView('map');
    harness.detectChanges();
    expect(texts('.range-values')).toEqual(['0 – 50', '3 – 6']);
  });

  it('says why the list is empty', async () => {
    await open('/');
    respond();
    expect(texts('.empty-state')).toEqual(['No events yet. Be the first to create one!']);
    await select('Rides');
    respond();
    expect(texts('.empty-state')).toEqual(['No rides yet. Be the first to create one!']);
    page.onFiltersChange({ rideType: 'mtb' });
    respond();
    expect(texts('.empty-state')).toEqual(['No rides match your filters.']);
    await select('Runs');
    respond();
    expect(texts('.empty-state')).toEqual(['No runs yet. Be the first to create one!']);
  });

  it('says when events could not be loaded, and tries again', async () => {
    await open('/?sport=run');
    respond(event(1, 'run'));
    await select('All');
    responses[1].error({ status: 500 });
    harness.detectChanges();
    expect(texts('.event-name')).toEqual([]);
    expect(texts('.empty-state')).toEqual([]);
    expect(texts('.load-error-text')).toEqual(["Sorry, we couldn't load the events."]);

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.btn-retry')!.click();
    expect(api.getEvents.calls.mostRecent().args).toEqual([undefined, {}, 'all']);
    respond(event(1, 'run'), event(2, 'ride'));
    expect(texts('.event-name')).toEqual(['run 1', 'ride 2']);
    expect(texts('.load-error-text')).toEqual([]);
  });

  it('offers to create every sport on the main site', async () => {
    await open('/?sport=ride');
    expect(texts('.btn-create')).toEqual(['+ Run', '+ Ride', '+ Padel']);
    expect(Array.from(harness.routeNativeElement!.querySelectorAll('.btn-create')).map(link => link.getAttribute('href')))
      .toEqual(['/run/create', '/ride/create', '/padel/create']);
  });

  it('only offers to create the sport of the tab on the map, and every sport in the list', async () => {
    const all = ['+ Run', '+ Ride', '+ Padel'];
    await open('/');
    for (const [name, onMap] of [['All', all], ['Runs', ['+ Run']], ['Rides', ['+ Ride']], ['Padel', ['+ Padel']]] as const) {
      await select(name);
      page.switchView('map');
      harness.detectChanges();
      expect(texts('.map-create-cta .btn-create')).withContext(`${name}, map`).toEqual([...onMap]);
      page.switchView('list');
      harness.detectChanges();
      expect(texts('.create-cta .btn-create')).withContext(`${name}, list`).toEqual(all);
    }
  });

  it('changes the button on the map with the tabs', async () => {
    await open('/?sport=padel');
    page.switchView('map');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.btn-create')!.getAttribute('href')).toBe('/padel/create');
    await select('Runs');
    expect(texts('.btn-create')).toEqual(['+ Run']);
    await select('All');
    expect(texts('.btn-create')).toEqual(['+ Run', '+ Ride', '+ Padel']);
  });

  for (const [host, sport, other, create] of [['run.wivvus.com', 'run', 'ride', '+ Run'], ['cycle.wivvus.com', 'ride', 'run', '+ Ride'], ['padel.wivvus.com', 'padel', 'run', '+ Padel']] as const) {
    describe(`on ${host}`, () => {
      useSites('run', 'ride', 'padel');
      beforeEach(() => visit(host));

      it(`only has ${EVENT_NOUNS[sport]}s, whatever the address says`, async () => {
        await open(`/?sport=${other}`);
        expect(api.getEvents).toHaveBeenCalledOnceWith(undefined, {}, sport);
        expect(page.sport).toBe(sport);
        page.onFiltersChange({ maxPace: 6, minSpeed: 20, level: 3 });
        expect(api.getEvents.calls.mostRecent().args.slice(1)).toEqual([{ run: { maxPace: 6 }, ride: { minSpeed: 20 }, padel: { level: 3 } }[sport], sport]);
        await harness.navigateByUrl('/');
        expect(page.sport).toBe(sport);
        expect(texts('.btn-create')).toEqual([create]);
        page.switchView('map');
        harness.detectChanges();
        expect(texts('.btn-create')).toEqual([create]);
      });

      it('has a link to the main site instead of tabs', async () => {
        await open('/');
        expect(texts('.sport-tabs a')).toEqual(['See all events on wivvus.com']);
        expect(harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.sport-tabs a')!.href).toBe('https://wivvus.com/');
      });
    });
  }

  it('shows runs and rides as usual if the API also has a sport that the website does not know', async () => {
    TestBed.overrideProvider(ApiService, { useFactory: (http: HttpClient) => new ApiService(http), deps: [HttpClient] } as any);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    await open('/');
    TestBed.inject(HttpTestingController).expectOne(({ url }) => url.includes('/events?'))
      .flush([{ ...event(1, 'run'), sport: 'chess', name: 'Chess 1' }, event(2, 'run'), event(3, 'ride')]);
    harness.detectChanges();
    expect(texts('.event-name')).toEqual(['run 2', 'ride 3']);
    expect(Array.from(harness.routeNativeElement!.querySelectorAll('.event-name svg')).map(icon => icon.getAttribute('aria-label'))).toEqual(['Run', 'Ride']);
  });
});
