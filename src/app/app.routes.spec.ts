import { CUSTOM_ELEMENTS_SCHEMA, Component, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { AccountComponent } from '../components/account/account.component';
import { AdminEventsComponent } from '../components/admin/events/adminEvents.component';
import { AdminUserComponent } from '../components/admin/user/adminUser.component';
import { AdminUsersComponent } from '../components/admin/users/adminUsers.component';
import { AuthGoogleCallbackComponent } from '../components/auth-google-callback/authGoogleCallback.component';
import { CookiesComponent } from '../components/cookies/cookies.component';
import { CreateEventComponent } from '../components/event/create/createEvent.component';
import { EditEventComponent } from '../components/event/edit/editEvent.component';
import { EventDetailComponent } from '../components/event/detail/eventDetail.component';
import { EventReviewComponent } from '../components/event/review/eventReview.component';
import { EventsListComponent } from '../components/event/list/eventsList.component';
import { LoginComponent } from '../components/login/login.component';
import { NotFoundComponent } from '../components/not-found/notFound.component';
import { PadelDetailComponent } from '../components/padel/detail/padelDetail.component';
import { PadelFormComponent } from '../components/padel/form/padelForm.component';
import { RegisterComponent } from '../components/register/register.component';
import { RideDetailComponent } from '../components/ride/detail/rideDetail.component';
import { RideFormComponent } from '../components/ride/form/rideForm.component';
import { SetPasswordComponent } from '../components/set-password/setPassword.component';
import { AuthService } from '../services/authentication/auth.service';
import { SiteService } from '../services/site/site.service';
import { SSR_RESPONSE } from '../tokens/ssr.tokens';
import { safeReturnUrl } from '../utils/return-url';
import { useSites, visit } from '../utils/sites.testing';
import { routes } from './app.routes';

@Component({ standalone: true, template: '<router-outlet></router-outlet>', schemas: [CUSTOM_ELEMENTS_SCHEMA] })
class RootComponent {}

describe('Routes', () => {
  let router: Router;
  let leave: jasmine.Spy;
  let loggedIn: boolean;

  beforeEach(() => {
    loggedIn = true;
    TestBed.configureTestingModule({
      imports: [RootComponent],
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: { isAuthenticated: () => loggedIn } },
      ],
    });
  });

  const start = (host: string): void => {
    visit(host);
    leave = spyOn(TestBed.inject(SiteService), 'leave');
    router = TestBed.inject(Router);
  };
  /** The page that opens, or null if none does. Nothing is rendered, as there is no outlet. */
  const open = async (url: string): Promise<unknown> => {
    const opened = await router.navigateByUrl(url);
    let route = router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return opened ? route.component : null;
  };
  /** Follows a link that leads to another site. */
  const leaveTo = async (url: string): Promise<URL> => {
    leave.calls.reset();
    expect(await open(url)).toBeNull();
    expect(leave).toHaveBeenCalledTimes(1);
    return new URL(leave.calls.mostRecent().args[0]);
  };

  const mainPages: [string, unknown][] = [
    ['/login', LoginComponent], ['/register', RegisterComponent], ['/set-password', SetPasswordComponent],
    ['/auth/google/callback', AuthGoogleCallbackComponent], ['/account', AccountComponent], ['/admin', AdminEventsComponent],
    ['/admin/run/7/edit', EditEventComponent], ['/admin/ride/7/edit', RideFormComponent], ['/admin/padel/7/edit', PadelFormComponent],
    ['/admin/users', AdminUsersComponent], ['/admin/user/7', AdminUserComponent],
  ];
  const sportPages: [string, unknown][] = [
    ['/run/create', CreateEventComponent], ['/run/7/edit', EditEventComponent], ['/run/7/review', EventReviewComponent], ['/run/7', EventDetailComponent],
    ['/ride/create', RideFormComponent], ['/ride/7/edit', RideFormComponent], ['/ride/7/review', EventReviewComponent], ['/ride/7', RideDetailComponent],
    ['/events/create', CreateEventComponent], ['/events/7/edit', EditEventComponent], ['/events/7', EventDetailComponent],
  ];

  const padelPages: [string, unknown][] = [
    ['/padel/create', PadelFormComponent], ['/padel/7/edit', PadelFormComponent], ['/padel/7/review', EventReviewComponent], ['/padel/7', PadelDetailComponent],
  ];

  describe('to the cookie page', () => {
    useSites('run', 'ride');
    for (const host of ['wivvus.com', 'run.wivvus.com', 'cycle.wivvus.com']) {
      it(`work on ${host}`, async () => {
        start(host);
        expect(await open('/cookies')).toBe(CookiesComponent);
        expect(leave).not.toHaveBeenCalled();
      });
    }
  });

  for (const [name, hosts, on] of [
    ['with the sport sites off', ['wivvus.com', 'run.wivvus.com', 'evil.example', 'localhost'], []],
    ['with the sport sites on', ['wivvus.com', 'evil.example', 'run.wivvus.com.evil.example'], ['run', 'ride']],
  ] as [string, string[], ('run' | 'ride')[]][]) {
    describe(name, () => {
      useSites(...on);
      for (const host of hosts) {
        it(`has all pages on ${host}, but no short links`, async () => {
          start(host);
          for (const [url, page] of [...mainPages, ...sportPages, ...padelPages]) expect(await open(url)).withContext(url).toBe(page as any);
          expect(await open('/')).toBe(EventsListComponent);
          expect(TestBed.inject(Title).getTitle()).toBe('Wivvus');
          for (const url of ['/7', '/admin/run/7', '/admin/user', '/admin/users/7']) expect(await open(url)).withContext(url).toBe(NotFoundComponent);
          expect(leave).not.toHaveBeenCalled();
        });
      }
    });
  }

  for (const [host, sport, detail, title] of [['run.wivvus.com', 'run', EventDetailComponent, 'Runs | Wivvus'], ['cycle.wivvus.com', 'ride', RideDetailComponent, 'Rides | Wivvus']] as const) {
    describe(`on ${host}`, () => {
      useSites('run', 'ride');
      beforeEach(() => start(host));
      const other = sport === 'run' ? 'https://cycle.wivvus.com' : 'https://run.wivvus.com';
      const isOurs = (url: string) => url.startsWith(`/${sport}/`) || (sport === 'run' && url.startsWith('/events/'));

      it('has its own pages', async () => {
        for (const [url, page] of sportPages.filter(([url]) => isOurs(url))) expect(await open(url)).withContext(url).toBe(page as any);
        expect(await open('/')).toBe(EventsListComponent);
        expect(TestBed.inject(Title).getTitle()).toBe(title);
        expect(leave).not.toHaveBeenCalled();
      });

      it('opens short links in place', async () => {
        expect(await open('/7?attend=true')).toBe(detail);
        expect(router.url).toBe('/7?attend=true');
        for (const url of ['/7a', '/7/edit', '/abc', '/-7']) expect(await open(url)).withContext(url).toBe(NotFoundComponent);
      });

      it("sends the other sport's pages to its site", async () => {
        for (const [url] of sportPages.filter(([url]) => !isOurs(url))) {
          expect((await leaveTo(`${url}?x=1`)).href).toBe(`${other}${url.replace('/events/', '/run/')}?x=1`);
        }
      });

      it('sends padel, which has no site of its own, to the main site', async () => {
        for (const [url] of padelPages) expect((await leaveTo(`${url}?x=1`)).href).toBe(`https://wivvus.com${url}?x=1`);
      });

      it('sends login and account pages to the main site, to return to the current page', async () => {
        await open('/7?ref=x');
        for (const [url] of mainPages) {
          const target = await leaveTo(`${url}?message=a%26b`);
          expect(target.origin + target.pathname).toBe(`https://wivvus.com${url}`);
          expect(target.searchParams.get('message')).toBe('a&b');
          expect(target.searchParams.get('returnUrl')).toBe(`https://${host}/7?ref=x`);
        }
      });

      it('returns to the page that asked for the login', async () => {
        for (const [given, expected] of [
          [`/${sport}/7?attend=true&option=2`, `https://${host}/${sport}/7?attend=true&option=2`],
          [`https://${host}/7`, `https://${host}/7`],
          ['//evil.example', `https://${host}/`],
          ['https://evil.example/', `https://${host}/`],
          ['/login?returnUrl=/login', `https://${host}/`],
        ]) {
          const returnUrl = (await leaveTo(`/login?returnUrl=${encodeURIComponent(given)}`)).searchParams.get('returnUrl');
          expect(returnUrl).toBe(expected);
          expect(safeReturnUrl(returnUrl)).toBe(expected);
        }
      });

      it('asks to log in on the main site for pages that need it', async () => {
        loggedIn = false;
        await router.navigateByUrl(`/${sport}/7/edit?x=1`);
        await new Promise(resolve => setTimeout(resolve));
        const target = new URL(leave.calls.mostRecent().args[0]);
        expect(target.origin + target.pathname).toBe('https://wivvus.com/login');
        expect(target.searchParams.get('returnUrl')).toBe(`https://${host}/${sport}/7/edit?x=1`);
        expect(target.searchParams.get('message')).toContain('logged in');
      });
    });
  }

  describe('with only the runs site on', () => {
    useSites('run');

    it('sends rides to the main site', async () => {
      start('run.wivvus.com');
      expect((await leaveTo('/ride/7')).href).toBe('https://wivvus.com/ride/7');
    });
  });

  describe('on the server', () => {
    useSites('run', 'ride');

    it('does not redirect people to the login page, as they may be logged in', async () => {
      const response = jasmine.createSpyObj('Response', ['redirect']);
      TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
      TestBed.overrideProvider(SSR_RESPONSE, { useValue: response });
      visit('run.wivvus.com');
      router = TestBed.inject(Router);
      loggedIn = false;
      expect(await open('/run/create')).toBeNull();
      expect(response.redirect).not.toHaveBeenCalled();
      expect(await open('/ride/7')).toBeNull();
      expect(response.redirect).toHaveBeenCalledOnceWith(302, 'https://cycle.wivvus.com/ride/7');
    });
  });
});
