import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { Event, Sport } from '../../models/event.model';
import { SiteService } from '../../services/site/site.service';
import { useSites } from '../../utils/sites.testing';
import { AccountComponent } from './account.component';

describe('AccountComponent events', () => {
  useSites('run');

  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  const route = { snapshot: { queryParamMap: convertToParamMap({}) } };
  let fixture: ComponentFixture<AccountComponent>;

  const event = (id: number, sport: Sport): Event => ({ ...new Event(), id, sport, name: `My ${sport}`, start_time: '2099-07-01T09:30:00Z' });
  const rows = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.event-card'));

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getUserProfile', 'getUserEvents', 'getAttendees', 'deleteEvent']);
    api.getUserProfile.and.returnValue(of({ name: 'Ana', email: '', picture: '', role: '' }));
    api.getUserEvents.and.returnValue(of([event(1, 'run'), event(2, 'ride'), event(3, 'padel')]));
    api.getAttendees.and.returnValue(of({ attendees: [], is_attending: true, my_option_id: null, sign_up_options: [] }));
    api.deleteEvent.and.returnValue(of({}));
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventDeleted']);
    TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { getProvider: () => 'local', getUser: () => null, isAuthenticated: () => true } },
      ],
    });
    fixture = TestBed.createComponent(AccountComponent);
    fixture.componentInstance.switchSection('events');
    fixture.detectChanges();
  });

  it('labels each event with its sport', () => {
    expect(rows().map(row => row.querySelector('svg')!.getAttribute('aria-label'))).toEqual(['Run', 'Ride', 'Padel']);
  });

  it('opens the event of a rating through the run page, which redirects to that of its sport', () => {
    fixture.componentInstance.viewRatingEvent({ event_id: 3, event_name: 'My padel', user_name: 'Bea', avatar_url: '', score: 5 });
    expect(router.navigate).toHaveBeenCalledOnceWith(['/run', 3]);
  });

  it('goes back to the sport site that sent the person here, or home', () => {
    const open = spyOn(TestBed.inject(SiteService), 'open');
    const back = () => fixture.nativeElement.querySelector('.btn-back').click();
    back();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
    for (const [returnUrl, target] of [['https://run.wivvus.com/7', 'https://run.wivvus.com/7'], ['https://evil.example/', '/']]) {
      route.snapshot.queryParamMap = convertToParamMap({ returnUrl });
      back();
      expect(open.calls.mostRecent().args).toEqual([target]);
    }
  });

  for (const [index, id, sport] of [[0, 1, 'run'], [1, 2, 'ride'], [2, 3, 'padel']] as const) {
    it(`uses the ${sport} pages and endpoints for a ${sport}`, () => {
      spyOn(window, 'confirm').and.returnValue(true);
      const click = (action: string) => rows()[index].querySelector<HTMLButtonElement>(`.btn-row-${action}`)!.click();
      click('view');
      expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, id]);
      click('edit');
      expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, id, 'edit']);
      click('expand');
      expect(api.getAttendees).toHaveBeenCalledOnceWith(id, sport);
      click('delete');
      expect(api.deleteEvent).toHaveBeenCalledOnceWith(id, sport);
      expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(id, sport);
    });
  }
});

describe('AccountComponent when loading fails', () => {
  let fixture: ComponentFixture<AccountComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AuthService, useValue: jasmine.createSpyObj('AuthService', { isAuthenticated: true, getProvider: 'local', getUser: { db_id: 3 } }) },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['eventDeleted']) },
      ],
    });
    fixture = TestBed.createComponent(AccountComponent);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/user/profile')).flush({ name: 'Zoe', email: 'zoe@example.com' });
  });

  afterEach(() => http.verify());

  const click = (button: HTMLButtonElement): void => {
    button.click();
    fixture.detectChanges();
  };
  const alert = () => el.querySelector('[role="alert"]')?.textContent;
  const empty = () => el.querySelector('.events-empty')?.textContent?.trim();
  const retryButton = () => el.querySelector<HTMLButtonElement>('.btn-retry')!;

  for (const { section, tab, path, error, emptyText, none, some, items } of [
    {
      section: 'Manage Events', tab: 2, path: '/user/events',
      error: "Sorry, we couldn't load your events.", emptyText: "You haven't created any events yet.",
      none: [], some: [{ ...new Event(7, 'Morning run'), start_time: '2999-01-09T09:30:00Z' }], items: '.event-card',
    },
    {
      section: 'My Ratings', tab: 3, path: '/user/3/ratings',
      error: "Sorry, we couldn't load your ratings.", emptyText: 'No ratings yet.',
      none: { ratings: [], average: null },
      some: { ratings: [{ event_id: 7, event_name: 'Morning run', user_name: 'Ana', score: 5, comment: '' }], average: 5 }, items: '.rating-card',
    },
  ]) {
    describe(section, () => {
      const openSection = () => click(el.querySelector<HTMLButtonElement>(`.nav-item:nth-child(${tab})`)!);
      const respond = (body: object, status = 200): void => {
        http.expectOne(req => req.url.endsWith(path)).flush(body, { status, statusText: 'Status' });
        fixture.detectChanges();
      };

      it('says that loading failed until it works', () => {
        openSection();
        respond({}, 500);
        expect(alert()).toBe(error);
        expect(empty()).toBeUndefined();

        click(retryButton());
        expect(retryButton().textContent).toBe('Loading…');
        // Screen readers announce the text when it comes back.
        expect(alert()).toBe('');
        click(retryButton());
        respond({}, 500);
        expect(alert()).toBe(error);
        expect(retryButton().textContent).toBe('Try again');

        click(retryButton());
        respond(some);
        expect(alert()).toBeUndefined();
        expect(empty()).toBeUndefined();
        expect(el.querySelectorAll(items).length).toBe(1);
      });

      it('tries again when it is reopened', () => {
        openSection();
        respond({}, 500);
        openSection();
        respond(none);
        expect(alert()).toBeUndefined();
        expect(empty()).toBe(emptyText);
      });

      it('says when there are none', () => {
        openSection();
        respond(none);
        expect(alert()).toBeUndefined();
        expect(empty()).toBe(emptyText);
      });
    });
  }
});

describe('AccountComponent link to the admin panel', () => {
  for (const [name, role, shown] of [
    ['shows it to admins', 'admin', true],
    ['hides it from everyone else', 'user', false],
    ['hides it without a role', undefined, false],
  ] as const) {
    it(name, () => {
      TestBed.configureTestingModule({
        imports: [AccountComponent],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: AuthService, useValue: { getProvider: () => 'google', getUser: () => null, isAuthenticated: () => true } },
        ],
      });
      const fixture = TestBed.createComponent(AccountComponent);
      const link = () => fixture.nativeElement.querySelector('a[href="/admin"]');
      fixture.detectChanges();
      expect(link()).toBeNull();
      TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/user/profile')).flush({ name: 'Zoe', email: 'zoe@example.com', picture: '', role });
      fixture.detectChanges();
      expect(!!link()).toBe(shown);
    });
  }
});

describe('AccountComponent deleting the account', () => {
  it('says what is deleted first', () => {
    const api = jasmine.createSpyObj('ApiService', { getUserProfile: of({ name: 'Ana', email: '', picture: '', role: '' }), deleteAccount: of({}) });
    const auth = jasmine.createSpyObj('AuthService', { isAuthenticated: true, getProvider: 'google', getUser: null, logout: undefined });
    TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['accountDeleted']) },
      ],
    });
    const fixture = TestBed.createComponent(AccountComponent);
    fixture.detectChanges();
    const what = /account, all your events, and the ratings and comments you gave/;
    expect(fixture.nativeElement.querySelector('.danger-desc').textContent).toMatch(what);

    const confirmed = spyOn(window, 'confirm').and.returnValue(false);
    const press = () => fixture.nativeElement.querySelector('.btn-delete').click();
    press();
    expect(confirmed.calls.mostRecent().args[0]).toMatch(what);
    expect(api.deleteAccount).not.toHaveBeenCalled();
    confirmed.and.returnValue(true);
    press();
    expect(api.deleteAccount).toHaveBeenCalledTimes(1);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
