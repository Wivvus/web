import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AccountComponent } from './account.component';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { Event } from '../../models/event.model';

describe('AccountComponent', () => {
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
        expect(retryButton().textContent).toBe('Loading...');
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
