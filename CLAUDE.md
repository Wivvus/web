# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Git workflow

You may commit and push without asking for confirmation once the work is finished and the build and tests pass. Summarise what was done afterwards. Pushing to `main` deploys to the live site, so only push shippable work there. Never force-push without asking.

## Repositories

This project spans two repos that are developed together:
- **`/Wivvus/web`** — Angular 17 frontend (this repo)
- **`/Wivvus/api`** — Go/Gin backend (`/home/phil/proyectos/src/github.com/Wivvus/api`)

Issues and tasks are tracked in the **[Run Wivvus](https://github.com/orgs/Wivvus/projects/2)** GitHub project.

## Commands

### Frontend (this repo)
```bash
npx ng serve --host 127.0.0.1 --port 4200   # dev server
npx ng build                                  # production build
npx ng test                                   # run unit tests
```

### Backend (`/Wivvus/api`)
```bash
# Requires env vars — load from wivvus.env first:
source wivvus.env && go run cmd/api/main.go

# Or build and run:
go build -o /tmp/wivvus-api ./cmd/api/ && source wivvus.env && /tmp/wivvus-api

# Postgres via podman (if not already running):
make start-postgres
```

### Git remotes
- **web** repo: remote is `upstream` → `git push upstream main`
- **api** repo: remote is `upstream` → `git push upstream main`

## Frontend architecture

**Angular 17, standalone components** — no NgModules. Every component declares its own `imports: []`.

**Folder structure:**
- `src/components/` — one folder per feature, each containing `.component.ts`, `.template.html`, `.style.less`
- `src/services/` — `api/api.service.ts` (all HTTP calls), `authentication/auth.service.ts`, `metrics/metrics.service.ts`, `admin/admin.service.ts`, `location/`
- `src/models/` — shared TypeScript interfaces: `event.model.ts` (`Event`, `SignUpOption`, `RatingInfo`, etc.) and `admin-event.model.ts` and `admin-user.model.ts` for the admin panel
- `src/environments/` — `environment.development.ts` is used in source imports; Angular's `fileReplacements` in `angular.json` swaps it for `environment.ts` during production builds. **Do not change the import path.**
- `src/guards/auth/` — `authGuard` for route protection

**Sites:** wivvus.com has all sports. run.wivvus.com and cycle.wivvus.com have one each (`SiteSport`), and are switched on in `src/environments` (see [docs/sport-sites.md](docs/sport-sites.md)). `src/utils/sites.ts` maps exact hostnames to sports, and gives the other sports, such as padel, the main site; never use the Host header itself. `SiteService` says which site this is and goes to the others. While a sport site is off, `server.ts` redirects everything on it to wivvus.com. Canonical URLs, the sitemap and links in emails always use wivvus.com.

**Routing** (`src/app/app.routes.ts`):
- `/` — EventsListComponent (map + list); `?sport=run`, `?sport=ride` or `?sport=padel` selects a tab, otherwise all sports are shown. `filtersForSport` decides which filters count on each tab; the others are remembered but not sent. A sport site has no tabs and only its own sport.
- `/:id` — short link to an event, only on the sport sites
- `/run/:id`, `/ride/:id`, `/padel/:id` — EventDetailComponent, RideDetailComponent and PadelDetailComponent, all built on EventPageComponent; an event of another sport redirects to its own page
- `/run/:id/review`, `/ride/:id/review`, `/padel/:id/review` — EventReviewComponent (auth-guarded)
- `/run/create`, `/run/:id/edit` — create/edit forms (auth-guarded)
- `/ride/create`, `/ride/:id/edit` — RideFormComponent, for both creating and editing (auth-guarded)
- `/padel/create`, `/padel/:id/edit` — PadelFormComponent, for both creating and editing (auth-guarded)
- `/events/:id`, `/events/create`, `/events/:id/edit` — legacy redirects to `/run/...`
- `/account` — AccountComponent (auth-guarded)
- `/admin` — AdminComponent, whose child routes are the pages of the admin panel. It asks the API for the user's `role`, and shows "page not found" to everyone who isn't an admin. The server doesn't know who is logged in, so it always answers with "Loading…" and a 404, and the browser decides what to show. The 404 keeps it out of search engines. This counts for every page of the panel, so add new ones as children, without a guard or title
  - `/admin` — AdminEventsComponent, the list of the events of all sports. The search and page are in the address, and stay there on the other pages of the panel, to return to the same list
  - `/admin/run/:id/edit`, `/admin/ride/:id/edit`, `/admin/padel/:id/edit` — the ordinary edit forms with `data: { admin: true }`, which use the API's admin routes, allow past events and return to the list. The ordinary edit pages are only for the organiser
  - `/admin/users` — AdminUsersComponent, the list of all users. Only the page is in the address: the search can be an email address, so it is in the history state (`AdminUsersState`) and in the body of the request. Never put email addresses in the address of a page or request
  - `/admin/user/:id` — AdminUserComponent: a user with their events, to change the name or delete them, which emails them and everyone attending their upcoming events. Edit forms opened from there return there
  - Pages that show users have the class `ph-no-capture`, which keeps names and email addresses out of PostHog's statistics about clicks
  - `AdminNavComponent` links the two lists
  - `AdminService` returns to the lists, and deals with a 401 or 403 from an admin route: after a 403 the panel becomes "page not found"
- `/login`, `/register`, `/set-password` — auth flows
- `/auth/google/callback` — OAuth2 code exchange

The login, account and admin pages are only on wivvus.com: on a sport site, `mainSiteGuard` goes there with a `returnUrl`. Likewise `sportGuard` sends the pages of other sports to their own site, or to wivvus.com if they have none.

**Auth flow:**
- The login is in a cookie that wivvus.com shares with the sport sites (`login-storage.ts`): the token, provider and picture. Everything else comes from the token. Elsewhere, such as on localhost, the cookie is only for that host. Logins from before are moved from `localStorage`.
- If the browser blocks cookies, a new login is only kept in memory, with a notice in `AppComponent`. The sport sites don't know about it then, so go to a `returnUrl` through `AuthService.returnAddress`.
- The choice about optional cookies is shared the same way, and only `cookie-choice.service.ts` reads and writes it. Both use `utils/shared-cookie.ts`. PostHog's cookie is shared too, so a site may only remove it if there is no consent on any site (`MetricsService.consentMissing`).
- The web server gets the login cookie too, but must not use, log or render it. During server rendering nobody is logged in, and `authGuard` leaves the page to the browser. The API must never accept the cookie; it only reads the `Authorization` header.
- Open pages notice changes to the login when they get the focus (`AuthService.refresh`)
- A `returnUrl` can come from anyone: always pass it through `safeReturnUrl`, and go there with `SiteService.open`
- `AuthService` decodes JWTs client-side for expiry checks only; validation is server-side
- Two auth paths: Google OAuth2 redirect flow (via `startGoogleLogin()` + callback component, with a random `state` that is checked on return) and email/password
- `X-Auth-Provider` header sent with requests so backend knows which token type to verify

**Unknown sports:** the API can have events of a sport that this version of the website doesn't know, such as in a page opened before a release. `ApiService` and the sitemap leave them out with `knownEvents`; do the same in any new list of events. `SPORTS` in `event.model.ts` lists the sports that the website knows, and `SITE_SPORTS` in `sites.ts` those that have their own site. "Not a run" doesn't mean a ride: name the sport that something is for, and use `EVENT_NOUNS` to call an event something in a sentence, and `SPORT_CHOICES` for tabs and other choices between sports.

**Sign-up options:** `sign_up_options`, for every sport: all the ways to join, each with a `text`, `max_attendees` and, for padel, `price_per_player`. There is always at least one. The text is only empty if there is a single one, which then has no `id` and is shown as an ordinary button to join.
- `utils/event-limit.ts` says whether an option or the whole event is full, and has the texts about it; use it everywhere instead of comparing the numbers. An event is only full if every option is. The API decides who gets the last place, and answers 409 to everyone else, or 400 if the option is gone. The page then reloads the options with the attendance
- When editing, keep the `id` of each option: its people keep it when it is reworded. The people of a removed option move to the first one. The organiser takes the first option when creating an event, but can have another one later
- Never send back `options`, `max_attendees` or `padel.price_per_player`, which the API still has for older versions of this website: it ignores `sign_up_options` in a request with `options`, without an error. `eventPayload` in `api.service.ts` leaves them out

**Padel details:** `PadelDetails` in `event.model.ts`. Levels go from 1.0 to 7.0 with one decimal, and an event has a lowest and a highest one or is for all levels; `utils/padel-level.ts` checks them. Levels, prices and limits are typed in text fields and read by `utils/decimal.ts`, which takes a comma or a point and never guesses. The `level` filter is someone's own level. The `price_per_player` of an option is null if the organiser left it empty: `formatPadelPrice` then says "Nothing to pay" if a court is booked and "Unknown price" if not, and the form's hint says which. So never take missing details or a number that can't be read as null: `formatPadelPrice` gives an empty text for those, and the page then has to say that they couldn't be loaded. Prices and courts are only on the event page, not in lists, descriptions for search engines or statistics.

**Styling:** LESS with CSS custom properties defined globally (`--red`, `--yellow`, `--font`, `--radius-sm`, `--shadow-sm`, etc.). Component styles are scoped via Angular's view encapsulation.

## Backend architecture

**Go + Gin**, entry point at `cmd/api/main.go`. Package layout under `internal/`:

| Package | Responsibility |
|---------|---------------|
| `app/` | Router setup — delegates to `auth`, `events`, `ratings` sub-packages |
| `models/` | GORM models + repo types. `ConnectDB` runs `AutoMigrate` on startup. All DB access goes through repo structs (e.g. `EventRepo`, `AttendanceRepo`). |
| `middleware/` | `AuthRequired()` gin middleware; verifies either a local JWT (`X-Auth-Provider: local`) or a Google OIDC token. Sets `"user"` in gin context. |
| `tokens/` | HS256 JWT sign/verify; 30-day expiry; initialised with `JWT_SECRET` env var |
| `storage/` | DigitalOcean Spaces (S3-compatible) for avatar uploads. Google avatars are lazily copied to Spaces on first authenticated request. |
| `reminders/` | Background goroutine sending email reminders 12 hours before events |
| `email/` | Email sending (verification, password reset, reminders) |
| `metrics/` | PostHog event tracking |

**Models pattern:** Each domain type has a `*Repo` struct with methods that take/return plain structs. `ToAPI()` methods on models produce API-safe decorator structs (strips internal fields, joins related data). The `db` variable is package-level in `models/` — all repos share it.

**Required env vars** (see `wivvus.env`):
`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `PG_HOST`, `PG_PORT`, `PG_USER`, `PG_PASSWORD`, `PG_DB`, `DO_SPACES_KEY`, `DO_SPACES_SECRET`, `DO_SPACES_BUCKET`, `DO_SPACES_REGION`, `DO_SPACES_ENDPOINT`, `APP_URL`
