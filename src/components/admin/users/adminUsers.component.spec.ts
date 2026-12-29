import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AdminUser, AdminUsersPage } from '../../../models/admin-user.model';
import { AdminService } from '../../../services/admin/admin.service';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { AdminUsersComponent } from './adminUsers.component';

describe('AdminUsersComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: jasmine.SpyObj<AuthService>;
  let harness: RouterTestingHarness;
  /** Every address that the browser has shown. */
  let addresses: string[];

  const user = (overrides: Partial<AdminUser> = {}): AdminUser =>
    ({ id: 7, name: 'Ana', email: 'ana@example.com', logins: ['password'], joined_at: '2026-05-03T09:00:00Z', ...overrides });
  const pageOf = (users: AdminUser[], overrides: Partial<AdminUsersPage> = {}): Observable<AdminUsersPage> =>
    of({ users, total: users.length, page: 1, per_page: 25, ...overrides });
  const failure = (status: number, error?: string) => throwError(() => ({ status, error: error ? { error } : '404 page not found' }));

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getAdminUsers']);
    api.getAdminUsers.and.returnValue(pageOf([user(), user({ id: 8, name: '', email: 'bo@example.com', logins: ['password', 'google'] })]));
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'getUser', 'logout']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin/users', component: AdminUsersComponent }, { path: '**', children: [] }]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
      ],
    });
    TestBed.inject(Router).setUpLocationChangeListener(); // for going back
    addresses = [];
    TestBed.inject(Location).onUrlChange(url => addresses.push(url));
  });

  const open = async (url = '/admin/users'): Promise<void> => { harness = await RouterTestingHarness.create(url); };
  const back = async () => { TestBed.inject(Location).back(); await settle(); };
  const el = () => harness.routeNativeElement!;
  const text = (selector: string) => { harness.detectChanges(); return el().querySelector(selector)?.textContent?.trim(); };
  const names = () => { harness.detectChanges(); return Array.from(el().querySelectorAll('.user-name')).map(name => name.textContent); };
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLElement>('button, a')).find(({ textContent }) => textContent!.trim() === label)!;
  const settle = async () => { await new Promise(resolve => setTimeout(resolve)); harness.detectChanges(); };
  const press = async (label: string) => { button(label).click(); await settle(); };
  const field = () => el().querySelector<HTMLInputElement>('#admin-search')!;
  const fill = (value: string) => { field().value = value; field().dispatchEvent(new CustomEvent('input')); };
  const lastRequest = () => api.getAdminUsers.calls.mostRecent().args;

  it('shows every user, outside the statistics', async () => {
    await open();
    expect(api.getAdminUsers).toHaveBeenCalledOnceWith('', 1);
    expect(names()).toEqual(['Ana', 'No name']);
    const [ana, bo] = Array.from(el().querySelectorAll('.user')).map(item => item.textContent);
    expect(ana).toMatch(/ana@example\.com.*Logs in with a password, joined .*2026/);
    expect(bo).toContain('Logs in with a password and Google');
    expect(Array.from(el().querySelectorAll('.user a')).map(link => link.getAttribute('href'))).toEqual(['/admin/user/7', '/admin/user/8']);
    expect(text('.status')).toBe('2 users');
    expect(el().querySelector('.user')!.closest('.ph-no-capture')).not.toBeNull();
    expect(el().querySelector('[aria-current]')?.textContent).toBe('Users');
  });

  it('keeps the search out of the address, but remembers it', async () => {
    api.getAdminUsers.and.callFake((_, page) => pageOf([user()], { page, total: 60 }));
    await open();
    fill(' ana@example.com ');
    await press('Search');
    expect(lastRequest()).toEqual(['ana@example.com', 1]);
    expect(api.getAdminUsers).toHaveBeenCalledTimes(2);
    await press('Next page');
    expect(lastRequest()).toEqual(['ana@example.com', 2]);
    expect(TestBed.inject(Router).url).toBe('/admin/users?page=2');
    expect(document.activeElement).toBe(el().querySelector('.status'));
    expect(text('.status')).toBe('60 users, page 2 of 3');

    await press('Open');
    expect(TestBed.inject(Router).url).toBe('/admin/user/7');
    expect(TestBed.inject(AdminService).usersState()).toEqual({ search: 'ana@example.com', page: 2, userId: undefined, message: undefined });
    await back();
    await settle();
    expect(lastRequest()).toEqual(['ana@example.com', 2]);
    expect(field().value).toBe('ana@example.com');

    await press('Previous page');
    expect(lastRequest()).toEqual(['ana@example.com', 1]);
    await press('Clear');
    expect(lastRequest()).toEqual(['', 1]);
    expect(button('Clear')).toBeUndefined();
    expect(addresses.length).toBeGreaterThan(4);
    expect(addresses.join()).not.toMatch(/ana|example|%40/);
  });

  it('goes back from a page of one search to that of another', async () => {
    api.getAdminUsers.and.callFake((_, page) => pageOf([user()], { page, total: 60 }));
    await open();
    fill('ana');
    await press('Search');
    await press('Next page');
    fill('bo');
    await press('Search');
    expect(lastRequest()).toEqual(['bo', 1]);
    await back();
    expect(lastRequest()).toEqual(['ana', 2]);
    await back();
    expect(lastRequest()).toEqual(['ana', 1]);
  });

  it('goes back and forward between searches with the same address', async () => {
    const forward = async () => { TestBed.inject(Location).forward(); await settle(); };
    await open('/elsewhere');
    await harness.navigateByUrl('/admin/users');
    for (const search of ['person1@', 'person2@', 'person2@']) {
      fill(search);
      await press('Search');
    }
    await press('Clear');
    for (const search of ['person2@', 'person1@', '']) {
      await back();
      expect(lastRequest()).toEqual([search, 1]);
      expect(field().value).toBe(search);
    }
    await forward();
    expect(lastRequest()).toEqual(['person1@', 1]);
    await forward();
    expect(lastRequest()).toEqual(['person2@', 1]);
    expect(field().value).toBe('person2@');
    expect(addresses.join()).not.toMatch(/person|%40/);
    for (let i = 0; i < 3; i++) await back();
    expect(TestBed.inject(Router).url).toBe('/elsewhere');
  });

  it('searches again when nothing in the search changed', async () => {
    await open();
    await press('Search');
    expect(api.getAdminUsers).toHaveBeenCalledTimes(2);
  });

  it('leaves out a page number that the API would refuse', async () => {
    await open('/admin/users?page=-2');
    expect(lastRequest()).toEqual(['', 1]);
  });

  it('goes to the last page if the address is after it', async () => {
    api.getAdminUsers.and.callFake((_, page) => pageOf(page > 2 ? [] : [user()], { page, total: 26 }));
    await open('/admin/users?page=9');
    await settle();
    expect(TestBed.inject(Router).url).toBe('/admin/users?page=2');
    expect(names()).toEqual(['Ana']);
  });

  it('says that nobody matches', async () => {
    api.getAdminUsers.and.returnValue(pageOf([]));
    await open();
    fill('x');
    await press('Search');
    expect(text('.status')).toBe('No users match your search.');
  });

  it('ignores a late answer to an earlier search', async () => {
    const [first, second] = [new Subject<AdminUsersPage>(), new Subject<AdminUsersPage>()];
    api.getAdminUsers.and.returnValues(first, second);
    await open();
    expect(text('.status')).toBe('Loading…');
    fill('b');
    await press('Search');
    second.next({ users: [user({ name: 'b' })], total: 1, page: 1, per_page: 25 });
    first.next({ users: [user({ name: 'a' })], total: 1, page: 1, per_page: 25 });
    expect(names()).toEqual(['b']);
  });

  it('offers to try again after a failure, also when the API has no such address yet', async () => {
    api.getAdminUsers.and.returnValue(failure(404));
    await open();
    expect(text('[role="alert"]')).toBe("Sorry, we couldn't load the users.");
    api.getAdminUsers.and.returnValue(pageOf([user()]));
    await press('Try again');
    expect(el().querySelector('[role="alert"]')).toBeNull();
    expect(names()).toEqual(['Ana']);
  });

  it('leaves the panel when access or the login ends, without the search in the address', async () => {
    await open();
    const ended = jasmine.createSpy('ended');
    TestBed.inject(AdminService).accessEnded.subscribe(ended);
    api.getAdminUsers.and.returnValue(failure(403, 'admin access required'));
    fill('ana@example.com');
    await press('Search');
    expect(ended).toHaveBeenCalledTimes(1);
    expect(el().querySelector('[role="alert"]')).toBeNull();

    api.getAdminUsers.and.returnValue(failure(401, 'Invalid token'));
    await press('Search');
    expect(auth.logout.calls.mostRecent().args[0]).toContain(`/login?returnUrl=${encodeURIComponent('/admin/users')}&message=`);
  });

  it('returns to the user that was open, or says what happened', async () => {
    await open('/elsewhere');
    TestBed.inject(AdminService).openUsers({ search: 'ana', page: 2, userId: 8 });
    await settle();
    await settle();
    expect(api.getAdminUsers).toHaveBeenCalledOnceWith('ana', 2);
    expect(document.activeElement?.id).toBe('user-8');

    await harness.navigateByUrl('/elsewhere');
    TestBed.inject(AdminService).openUsers({ search: 'ana', page: 2, message: '“Cy” was deleted.' });
    await settle();
    await settle();
    expect(text('.notice')).toBe('“Cy” was deleted.');
    expect(document.activeElement).toBe(el().querySelector('.notice'));

    await harness.navigateByUrl('/elsewhere');
    await back();
    expect(lastRequest()).toEqual(['ana', 2]);
    expect(text('.notice')).toBe('');
  });
});
