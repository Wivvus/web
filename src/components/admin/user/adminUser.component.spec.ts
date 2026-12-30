import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of, throwError } from 'rxjs';
import { AdminEvent, AdminEventsPage } from '../../../models/admin-event.model';
import { AdminUser, AdminUserDetails } from '../../../models/admin-user.model';
import { AdminService } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { AdminUserComponent } from './adminUser.component';

describe('AdminUserComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: jasmine.SpyObj<AuthService>;
  let harness: RouterTestingHarness;
  let confirmed: jasmine.Spy;

  const details = (overrides: Partial<AdminUserDetails> = {}): AdminUserDetails => ({
    id: 7, name: 'Ana', email: 'ana@example.com', logins: ['google'], joined_at: '2026-05-03T09:00:00Z', own_account: false,
    organising: 3, organising_upcoming: 2, organising_attendees: 12, attending: 1, ratings_given: 2, ...overrides,
  });
  const event = (overrides: Partial<AdminEvent> = {}): AdminEvent => ({
    id: 5, sport: 'run', name: 'Hills', start_time: '2099-07-01T09:30:00Z', timezone: 'UTC', creator_id: 7,
    creator_name: 'Ana', attendee_count: 3, rating_count: 0, has_route: false, ...overrides,
  });
  const failure = (status: number, error?: string) => throwError(() => ({ status, error: error ? { error } : '404 page not found' }));

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getAdminUser', 'getAdminUserEvents', 'renameUserAsAdmin', 'deleteUserAsAdmin']);
    api.getAdminUser.and.returnValue(of(details()));
    api.getAdminUserEvents.and.callFake((_, role, page) => of(role === 'organiser'
      ? { events: [event({ name: `Hills ${page}` })], total: 26, page, per_page: 25 }
      : { events: [event({ id: 6, sport: 'ride', name: 'Loop', creator_name: 'Bo', start_time: '2020-07-01T09:30:00Z' })], total: 1, page, per_page: 25 }));
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'getUser', 'logout']);
    confirmed = spyOn(window, 'confirm').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin/user/:id', component: AdminUserComponent }, { path: '**', children: [] }]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
      ],
    });
  });

  const open = async (): Promise<void> => {
    TestBed.inject(Router).setUpLocationChangeListener(); // for going back
    harness = await RouterTestingHarness.create('/elsewhere');
    await TestBed.inject(Router).navigateByUrl('/admin/user/7', { state: { search: 'ana@example.com', page: 2 } });
    harness.detectChanges();
  };
  const back = async () => { TestBed.inject(Location).back(); await settle(); };
  const el = () => harness.routeNativeElement!;
  const text = (selector: string) => { harness.detectChanges(); return el().querySelector(selector)?.textContent?.trim(); };
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button, a')).find(({ textContent }) => textContent!.trim() === label)!;
  const settle = async () => { await new Promise(resolve => setTimeout(resolve)); harness.detectChanges(); };
  const press = async (label: string) => { button(label).click(); await settle(); };
  const fill = (value: string) => {
    const field = el().querySelector<HTMLInputElement>('#user-name')!;
    field.value = value;
    field.dispatchEvent(new CustomEvent('input'));
  };
  const url = () => TestBed.inject(Router).url;
  const state = () => TestBed.inject(AdminService).usersState();
  const events = () => { harness.detectChanges(); return Array.from(el().querySelectorAll('.event')).map(item => item.textContent!); };

  it('shows the user and their events, outside the statistics', async () => {
    await open();
    expect(text('h1')).toBe('Ana');
    expect(text('dl')).toMatch(/ana@example\.com.*Google.*2026/);
    expect(el().querySelector('h1')!.closest('.ph-no-capture')).not.toBeNull();
    expect(api.getAdminUserEvents.calls.allArgs()).toEqual([[7, 'organiser', 1], [7, 'attendee', 1]]);
    const [organised, attended] = events();
    expect(organised).toMatch(/Hills 1.*Upcoming run, .*2099.*3 attending/);
    expect(organised).not.toContain('Organiser');
    expect(attended).toMatch(/Loop.*Past ride, .*Organiser: Bo, 3 attending/);
    expect(Array.from(el().querySelectorAll('.event a')).map(link => link.getAttribute('href'))).toEqual(
      ['/run/5', '/admin/run/5/edit', '/ride/6', '/admin/ride/6/edit']);
  });

  it('names padel events, and links to their form', async () => {
    api.getAdminUserEvents.and.returnValue(of({ events: [event({ sport: 'padel' })], total: 1, page: 1, per_page: 25 }));
    await open();
    expect(events()[0]).toMatch(/Upcoming padel event, .*2099/);
    expect(el().querySelector('.event a[href="/admin/padel/5/edit"]')).not.toBeNull();
  });

  it('goes through the pages of their events', async () => {
    await open();
    expect(text('admin-user-events .status')).toBe('26 events, page 1 of 2');
    await press('Next events');
    expect(events()[0]).toContain('Hills 2');
    expect(document.activeElement).toBe(el().querySelector('admin-user-events .status'));
    expect(button('Next events')).toBeUndefined();
    await press('Previous events');
    expect(events()[0]).toContain('Hills 1');
    expect(url()).toBe('/admin/user/7');
  });

  it('goes to the last page of their events if some are gone', async () => {
    await open();
    api.getAdminUserEvents.and.callFake((_, __, page) => of({ events: page > 1 ? [] : [event()], total: 1, page, per_page: 25 }));
    await press('Next events');
    expect(api.getAdminUserEvents.calls.mostRecent().args[2]).toBe(1);
    expect(text('admin-user-events .status')).toBe('1 event');
  });

  it('can load their events again after a failure', async () => {
    api.getAdminUserEvents.and.returnValue(failure(500));
    await open();
    expect(text('admin-user-events [role="alert"]')).toBe("Sorry, we couldn't load the events.");
    api.getAdminUserEvents.and.returnValue(of<AdminEventsPage>({ events: [], total: 0, page: 1, per_page: 25 }));
    await press('Try again');
    expect(text('admin-user-events .status')).toBe('None');
  });

  it('returns to the same list', async () => {
    await open();
    await press('Back to the users');
    expect(url()).toBe('/admin/users?page=2');
    expect(state()).toEqual({ search: 'ana@example.com', page: 2, userId: 7, message: undefined });
  });

  it('is returned to after editing an event', async () => {
    await open();
    await press('Edit');
    expect(url()).toBe('/admin/run/5/edit');
    TestBed.inject(AdminService).openList({ eventId: 5, message: "We couldn't find that run." });
    await settle();
    expect(url()).toBe('/admin/user/7');
    expect(text('.notice')).toBe("We couldn't find that run.");
    await press('Back to the users');
    expect(state()).toEqual({ search: 'ana@example.com', page: 2, userId: 7, message: undefined });
  });

  it('returns to the list if there is no such user', async () => {
    api.getAdminUser.and.returnValue(failure(404, 'user not found'));
    await open();
    await settle();
    expect(url()).toBe('/admin/users?page=2');
    expect(state().message).toBe("We couldn't find that user.");
    expect(state().search).toBe('ana@example.com');
  });

  it('can be loaded again after a failure, also when the API has no such address yet', async () => {
    api.getAdminUser.and.returnValue(failure(404));
    await open();
    expect(text('.load-error-text')).toBe("Sorry, we couldn't load this user.");
    api.getAdminUser.and.returnValue(of(details()));
    await press('Try again');
    expect(text('h1')).toBe('Ana');
    expect(el().querySelector('.load-error-text')).toBeNull();
  });

  it('ignores a late answer after leaving', async () => {
    const answer = new Subject<AdminUserDetails>();
    api.getAdminUser.and.returnValue(answer);
    await open();
    await harness.navigateByUrl('/elsewhere');
    expect(answer.observed).toBeFalse();
  });

  describe('changing the name', () => {
    it('saves it once', async () => {
      const answer = new Subject<AdminUser>();
      api.renameUserAsAdmin.and.returnValue(answer);
      await open();
      fill(' Anna ');
      await press('Save name');
      expect(button('Saving…').disabled).toBeTrue();
      expect(button('Delete user').disabled).toBeTrue();
      el().querySelector('form')!.dispatchEvent(new CustomEvent('submit', { cancelable: true }));
      expect(api.renameUserAsAdmin).toHaveBeenCalledOnceWith(7, ' Anna ');
      answer.next({ ...details(), name: 'Anna' });
      expect(text('h1')).toBe('Anna');
      expect(text('.notice')).toBe('The name is now “Anna”.');
      expect(document.activeElement).toBe(el().querySelector('.notice'));

      api.renameUserAsAdmin.and.returnValue(of({ ...details(), name: 'Anna' }));
      await press('Save name');
      expect(text('.notice')).toBe('The name is the same as before.');
    });

    it('says what is wrong, and keeps what was typed', async () => {
      await open();
      fill('123');
      for (const [status, error, message] of [
        [400, 'name must contain at least one letter', 'name must contain at least one letter'],
        [500, 'failed to save user', 'Sorry, something went wrong while saving the name. Please try again.'],
      ] as const) {
        api.renameUserAsAdmin.and.returnValue(failure(status, error));
        await press('Save name');
        expect(text('#name-error')).toBe(message);
        expect(document.activeElement?.id).toBe('user-name');
        (document.activeElement as HTMLElement).blur();
        expect(text('h1')).toBe('Ana');
        expect(el().querySelector<HTMLInputElement>('#user-name')!.value).toBe('123');
      }
    });

    it('leaves the panel when access or the login ends', async () => {
      await open();
      const ended = jasmine.createSpy('ended');
      TestBed.inject(AdminService).accessEnded.subscribe(ended);
      api.renameUserAsAdmin.and.returnValue(failure(403));
      await press('Save name');
      expect(ended).toHaveBeenCalledTimes(1);
      api.renameUserAsAdmin.and.returnValue(failure(401));
      await press('Save name');
      expect(auth.logout.calls.mostRecent().args[0]).toMatch(/^\/login\?returnUrl=%2Fadmin%2Fuser%2F7&message=.*not%20saved/);
    });
  });

  describe('deleting', () => {
    const question = () => confirmed.calls.mostRecent().args[0] as string;

    it('says what is removed and who is emailed', async () => {
      confirmed.and.returnValue(false);
      const cases: [Partial<AdminUserDetails>, RegExp[], RegExp][] = [
        [{}, [/^Delete the account of “Ana” \(ana@example\.com\)\?/, /3 events they organise, with 12 sign-ups from other people, and any ratings and uploaded GPX routes/,
          /their attendance at 1 event of other people/, /also removes from Wivvus:\n(- .*\n)+- 2 ratings they gave to events of other people, with any comments\n/,
          /They and everyone else attending their 2 upcoming events will get an email saying that the event is cancelled\./, /cannot be undone/], /nobody|visible/],
        [{ organising: 1, organising_upcoming: 0, organising_attendees: 0, attending: 0, ratings_given: 0 },
          [/- 1 event they organise, and any/, /no upcoming events, so nobody will get an email/], /sign-up|their attendance|they gave|everyone/],
        [{ organising: 0, organising_upcoming: 0, attending: 0, ratings_given: 1 }, [/removes from Wivvus:\n- 1 rating they gave/], /they organise|their attendance/],
        [{ name: '', organising: 0, organising_upcoming: 0, attending: 0, ratings_given: 0 }, [/^Delete the account of “ana@example\.com”\?/], /also removes/],
      ];
      await open();
      for (const [overrides, wanted, unwanted] of cases) {
        api.getAdminUser.and.returnValue(of(details(overrides)));
        await harness.navigateByUrl('/elsewhere');
        await harness.navigateByUrl('/admin/user/7');
        await press('Delete user');
        for (const pattern of wanted) expect(question()).toMatch(pattern);
        expect(question()).toContain('They can sign up again with the same email address.');
        expect(question()).not.toMatch(unwanted);
      }
      expect(api.deleteUserAsAdmin).not.toHaveBeenCalled();
    });

    it('deletes once, and returns to the list', async () => {
      const answer = new Subject<{ emails: number }>();
      api.deleteUserAsAdmin.and.returnValue(answer);
      await open();
      await press('Delete user');
      expect(button('Deleting…').disabled).toBeTrue();
      button('Deleting…').click();
      expect(confirmed).toHaveBeenCalledTimes(1);
      expect(api.deleteUserAsAdmin).toHaveBeenCalledOnceWith(7);
      answer.next({ emails: 3 });
      await settle();
      expect(url()).toBe('/admin/users?page=2');
      expect(state()).toEqual({ search: 'ana@example.com', page: undefined, userId: undefined, message: '“Ana” was deleted. 3 emails about cancelled events will be sent.' });
      await back();
      expect(url()).toBe('/elsewhere');
    });

    it('says that someone else deleted them', async () => {
      api.deleteUserAsAdmin.and.returnValue(failure(404, 'user not found'));
      await open();
      await press('Delete user');
      expect(state().message).toBe('“Ana” had already been deleted.');
    });

    it('can be tried again after a failure', async () => {
      await open();
      for (const status of [0, 404, 500]) {
        api.deleteUserAsAdmin.and.returnValue(failure(status));
        await press('Delete user');
        expect(text('.notice')).toContain('something went wrong while deleting “Ana”');
        expect(url()).toBe('/admin/user/7');
      }
      api.deleteUserAsAdmin.and.returnValue(of({ emails: 0 }));
      await press('Delete user');
      expect(state().message).toBe('“Ana” was deleted.');
    });

    it('is not possible for the own account', async () => {
      api.getAdminUser.and.returnValue(of(details({ own_account: true })));
      await open();
      expect(button('Delete user')).toBeUndefined();
      expect(el().textContent).toContain("This is your own account, so you can't delete it here.");
    });
  });
});
