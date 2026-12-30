import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AdminEvent, AdminEventsPage } from '../../../models/admin-event.model';
import { AdminService } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { AdminEventsComponent } from './adminEvents.component';

describe('AdminEventsComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: jasmine.SpyObj<AuthService>;
  let harness: RouterTestingHarness;
  let confirmed: jasmine.Spy;

  const event = (overrides: Partial<AdminEvent> = {}): AdminEvent => ({
    id: 7, sport: 'run', name: 'Hill reps', start_time: '2099-07-01T09:30:00+02:00', timezone: 'Europe/Madrid', creator_id: 2,
    creator_name: 'Ana', attendee_count: 3, rating_count: 0, has_route: false, ...overrides,
  });
  const pageOf = (events: AdminEvent[], overrides: Partial<AdminEventsPage> = {}): Observable<AdminEventsPage> =>
    of({ events, total: events.length, page: 1, per_page: 25, ...overrides });
  const failure = (status: number, error?: string) => throwError(() => ({ status, error: error ? { error } : '404 page not found' }));

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getAdminEvents', 'deleteEventAsAdmin']);
    api.getAdminEvents.and.returnValue(pageOf([event(), event({ id: 8, sport: 'ride', name: 'Loop', creator_name: '' })]));
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'getUser', 'logout']);
    confirmed = spyOn(window, 'confirm').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin', component: AdminEventsComponent }, { path: '**', children: [] }]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
      ],
    });
  });

  const open = async (url = '/admin'): Promise<void> => { harness = await RouterTestingHarness.create(url); };
  const el = () => harness.routeNativeElement!;
  const text = (selector: string) => { harness.detectChanges(); return el().querySelector(selector)?.textContent?.trim(); };
  const names = () => { harness.detectChanges(); return Array.from(el().querySelectorAll('.event-name')).map(name => name.textContent); };
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLElement>('button, a')).find(({ textContent }) => textContent!.trim() === label)!;
  const url = () => TestBed.inject(Router).url;
  const settle = async () => { await new Promise(resolve => setTimeout(resolve)); harness.detectChanges(); };
  const press = async (label: string) => { button(label).click(); await settle(); };
  const fill = (id: string, value: string, type = 'input') => {
    const field = el().querySelector<HTMLInputElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new CustomEvent(type));
  };
  const lastFilters = () => api.getAdminEvents.calls.mostRecent().args[0];

  it('shows every event with its actions', async () => {
    await open('/admin?q=x&page=1');
    expect(names()).toEqual(['Hill reps', 'Loop']);
    const [run, ride] = Array.from(el().querySelectorAll('.event')).map(item => item.textContent);
    expect(run).toMatch(/Run, .*2099.*9:30.*Organiser: Ana, 3 attending/);
    expect(ride).toMatch(/Ride, .*Organiser: unknown/);
    expect(Array.from(el().querySelectorAll('.event a')).map(link => link.getAttribute('href'))).toEqual(
      ['/run/7', '/admin/run/7/edit?q=x&page=1', '/ride/8', '/admin/ride/8/edit?q=x&page=1']);
    expect(text('.status')).toBe('2 events');
  });

  it('names a padel event, and links to its form', async () => {
    api.getAdminEvents.and.returnValue(pageOf([event({ sport: 'padel' })]));
    await open();
    expect(text('.event')).toMatch(/Padel, .*2099/);
    expect(button('Edit').getAttribute('href')).toBe('/admin/padel/7/edit');
  });

  it('can list only the events of one sport', async () => {
    await open('/admin?sport=padel');
    expect(lastFilters().sport).toBe('padel');
    const select = el().querySelector<HTMLSelectElement>('#admin-sport')!;
    expect(Array.from(select.options).map(option => [option.value, option.text])).toEqual([['all', 'All'], ['run', 'Runs'], ['ride', 'Rides'], ['padel', 'Padel']]);
    expect(select.value).toBe('padel');
    fill('admin-sport', 'run', 'change');
    await press('Search');
    expect(url()).toBe('/admin?sport=run');
  });

  it('keeps the search in the address', async () => {
    await open();
    expect(lastFilters()).toEqual({ search: '', sport: 'all', from: '', to: '', page: 1 });
    fill('admin-search', ' a&b;c+d 50% ');
    fill('admin-sport', 'ride', 'change');
    fill('admin-from', '2026-01-02');
    fill('admin-to', '2026-01-03');
    await press('Search');
    const filters = { search: 'a&b;c+d 50%', sport: 'ride' as const, from: '2026-01-02', to: '2026-01-03', page: 1 };
    expect(lastFilters()).toEqual(filters);
    expect(api.getAdminEvents).toHaveBeenCalledTimes(2);

    // As when reloading the page
    const address = url();
    await harness.navigateByUrl('/elsewhere');
    await harness.navigateByUrl(address);
    await settle();
    expect(lastFilters()).toEqual(filters);
    expect(['search', 'sport', 'from', 'to'].map(id => el().querySelector<HTMLInputElement>(`#admin-${id}`)!.value)).toEqual(['a&b;c+d 50%', 'ride', '2026-01-02', '2026-01-03']);

    await press('Clear');
    expect(url()).toBe('/admin');
    expect(lastFilters().search).toBe('');
    expect(button('Clear')).toBeUndefined();
  });

  it('searches again when nothing in the search changed', async () => {
    await open('/admin?sport=run');
    await press('Search');
    expect(url()).toBe('/admin?sport=run');
    expect(api.getAdminEvents).toHaveBeenCalledTimes(2);
  });

  it('leaves out values in the address that the API would refuse', async () => {
    await open(`/admin?q=${'a'.repeat(150)}&sport=swim&from=2026-02-31&to=today&page=-2`);
    expect(lastFilters()).toEqual({ search: 'a'.repeat(100), sport: 'all', from: '', to: '', page: 1 });
  });

  it('goes through the pages of a search', async () => {
    api.getAdminEvents.and.callFake(({ page }) => pageOf([event()], { page, total: 60 }));
    await open('/admin?q=hill');
    expect(text('.status')).toBe('60 events, page 1 of 3');
    expect(button('Previous page')).toBeUndefined();
    await press('Next page');
    expect(url()).toBe('/admin?q=hill&page=2');
    expect(document.activeElement).toBe(el().querySelector('.status'));
    await press('Next page');
    expect(text('.status')).toBe('60 events, page 3 of 3');
    expect(button('Next page')).toBeUndefined();
    await press('Previous page');
    await press('Previous page');
    expect(url()).toBe('/admin?q=hill');

    fill('admin-search', 'loop');
    await press('Next page');
    expect(lastFilters()).toEqual(jasmine.objectContaining({ search: 'hill', page: 2 }));
    fill('admin-search', 'loop');
    await press('Search');
    expect(url()).toBe('/admin?q=loop');
  });

  it('goes to the last page if the address is after it', async () => {
    api.getAdminEvents.and.callFake(({ page }) => pageOf(page > 2 ? [] : [event()], { page, total: 26 }));
    await open('/admin?page=9');
    await settle();
    expect(url()).toBe('/admin?page=2');
    expect(names()).toEqual(['Hill reps']);
  });

  it('can go past a page with only events that are left out', async () => {
    api.getAdminEvents.and.callFake(({ page }) => pageOf(page === 2 ? [] : [event()], { page, total: 60 }));
    await open('/admin?page=2');
    expect(names()).toEqual([]);
    expect(text('.status')).toBe('60 events, page 2 of 3');
    expect(button('Previous page')).toBeDefined();
    await press('Next page');
    expect(url()).toBe('/admin?page=3');
    expect(names()).toEqual(['Hill reps']);
  });

  it('says that there is nothing', async () => {
    api.getAdminEvents.and.returnValue(pageOf([]));
    await open();
    expect(text('.status')).toBe('There are no events yet.');
    fill('admin-search', 'x');
    await press('Search');
    expect(text('.status')).toBe('No events match your search.');
  });

  it('ignores a late answer to an earlier search', async () => {
    const [first, second] = [new Subject<AdminEventsPage>(), new Subject<AdminEventsPage>()];
    api.getAdminEvents.and.returnValues(first, second);
    await open('/admin?q=a');
    expect(text('.status')).toBe('Loading…');
    await harness.navigateByUrl('/admin?q=b');
    second.next({ events: [event({ name: 'b' })], total: 1, page: 1, per_page: 25 });
    first.next({ events: [event({ name: 'a' })], total: 1, page: 1, per_page: 25 });
    expect(names()).toEqual(['b']);
  });

  it('offers to try again after a failure, also when the API has no such address yet', async () => {
    api.getAdminEvents.and.returnValue(failure(404));
    await open();
    expect(text('[role="alert"]')).toBe("Sorry, we couldn't load the events.");
    expect(names()).toEqual([]);
    api.getAdminEvents.and.returnValue(pageOf([event()]));
    await press('Try again');
    expect(el().querySelector('[role="alert"]')).toBeNull();
    expect(names()).toEqual(['Hill reps']);
  });

  it('leaves the panel when access or the login ends', async () => {
    await open('/admin?q=hill');
    const ended = jasmine.createSpy('ended');
    TestBed.inject(AdminService).accessEnded.subscribe(ended);
    api.getAdminEvents.and.returnValue(failure(403, 'admin access required'));
    await press('Search');
    expect(ended).toHaveBeenCalledTimes(1);
    expect(el().querySelector('[role="alert"]')).toBeNull();

    api.getAdminEvents.and.returnValue(failure(401, 'Invalid token'));
    await press('Search');
    expect(auth.logout.calls.mostRecent().args[0]).toContain(`/login?returnUrl=${encodeURIComponent('/admin?q=hill')}&message=`);
  });

  it('returns to the event that was edited, or says what went wrong', async () => {
    await open('/elsewhere');
    TestBed.inject(AdminService).openList({ eventId: 8, message: "We couldn't find that run." });
    await settle();
    await settle();
    expect(document.activeElement?.id).toBe('event-8');
    expect(text('.notice')).toBe("We couldn't find that run.");
  });

  describe('deleting', () => {
    const question = () => confirmed.calls.mostRecent().args[0] as string;

    it('says what is removed and who is emailed', async () => {
      confirmed.and.returnValue(false);
      const cases: [Partial<AdminEvent>, RegExp[], RegExp][] = [
        [{}, [/^Delete the run “Hill reps” on .*2099/, /attendance of 3 people/, /organiser and everyone attending will get an email/, /cannot be undone/], /rating|GPX|nobody/],
        [{ sport: 'ride', start_time: '2020-07-01T09:30:00Z', attendee_count: 1, rating_count: 2, has_route: true },
          [/^Delete the ride/, /attendance of 1 person\n/, /2 ratings, which won't count for the organiser/, /uploaded GPX route/, /nobody will get an email/], /everyone attending/],
        [{ sport: 'padel' }, [/^Delete the padel event “Hill reps” on/], /GPX/],
        [{ attendee_count: 0 }, [/The organiser and everyone attending/], /also removes/],
      ];
      await open();
      for (const [overrides, wanted, unwanted] of cases) {
        api.getAdminEvents.and.returnValue(pageOf([event(overrides)]));
        await press('Search');
        await press('Delete');
        for (const pattern of wanted) expect(question()).toMatch(pattern);
        expect(question()).not.toMatch(unwanted);
      }
      expect(api.deleteEventAsAdmin).not.toHaveBeenCalled();
    });

    it('deletes once, and says who is emailed', async () => {
      const answer = new Subject<{ emails: number }>();
      api.deleteEventAsAdmin.and.returnValue(answer);
      await open();
      await press('Delete');
      const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('.event button'));
      expect(buttons.map(b => [b.textContent, b.disabled])).toEqual([['Deleting…', true], ['Delete', true]]);
      buttons.forEach(b => b.click());
      expect(confirmed).toHaveBeenCalledTimes(1);
      expect(api.deleteEventAsAdmin).toHaveBeenCalledOnceWith(7, 'run');

      const reload = new Subject<AdminEventsPage>();
      api.getAdminEvents.and.returnValue(reload);
      answer.next({ emails: 3 });
      expect(names()).toEqual(['Loop']);
      expect(text('.notice')).toBe('“Hill reps” was deleted. 3 people will get an email about it.');
      expect(document.activeElement).toBe(el().querySelector('.notice'));
      reload.next({ events: [event({ id: 9, name: 'New' })], total: 1, page: 1, per_page: 25 });
      expect(names()).toEqual(['New']);
      expect(button('Delete').hasAttribute('disabled')).toBeFalse();
    });

    it('says that someone else deleted it, and refreshes the list', async () => {
      api.deleteEventAsAdmin.and.returnValue(failure(404, 'event not found'));
      await open();
      api.getAdminEvents.and.returnValue(pageOf([]));
      await press('Delete');
      expect(text('.notice')).toBe('“Hill reps” had already been deleted.');
      expect(names()).toEqual([]);
    });

    it('can be tried again after a failure', async () => {
      await open();
      for (const status of [0, 404, 500]) {
        api.deleteEventAsAdmin.and.returnValue(failure(status));
        await press('Delete');
        expect(text('.notice')).toContain('something went wrong while deleting “Hill reps”');
        expect(names()).toEqual(['Hill reps', 'Loop']);
      }
      api.deleteEventAsAdmin.and.returnValue(of({ emails: 0 }));
      await press('Delete');
      expect(text('.notice')).toBe('“Hill reps” was deleted.');
    });
  });
});
