import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { LoginComponent } from '../components/login/login.component';
import { AuthGoogleCallbackComponent } from '../components/auth-google-callback/authGoogleCallback.component';
import { RegisterComponent } from '../components/register/register.component';
import { SetPasswordComponent } from '../components/set-password/setPassword.component';
import { authGuard } from '../guards/auth/auth.guard';
import { mainSiteGuard, shortLink, sportGuard } from '../guards/site/site.guard';
import { homeTitle } from '../services/seo/seo.service';
import { SiteService } from '../services/site/site.service';
import { EventsListComponent } from '../components/event/list/eventsList.component';
import { CreateEventComponent } from '../components/event/create/createEvent.component';
import { EventDetailComponent } from '../components/event/detail/eventDetail.component';
import { EditEventComponent } from '../components/event/edit/editEvent.component';
import { AccountComponent } from '../components/account/account.component';
import { AdminComponent } from '../components/admin/admin.component';
import { AdminEventsComponent } from '../components/admin/events/adminEvents.component';
import { AdminUserComponent } from '../components/admin/user/adminUser.component';
import { AdminUsersComponent } from '../components/admin/users/adminUsers.component';
import { NotFoundComponent } from '../components/not-found/notFound.component';
import { CookiesComponent } from '../components/cookies/cookies.component';
import { EventReviewComponent } from '../components/event/review/eventReview.component';
import { RideDetailComponent } from '../components/ride/detail/rideDetail.component';
import { RideFormComponent } from '../components/ride/form/rideForm.component';
import { PadelDetailComponent } from '../components/padel/detail/padelDetail.component';
import { PadelFormComponent } from '../components/padel/form/padelForm.component';

export const routes: Routes = [
  // Before the groups below, which would match the home page too
  {
    path: '',
    pathMatch: 'full',
    component: EventsListComponent,
    title: () => homeTitle(inject(SiteService).sport)
  },

  // Only on the main site
  {
    path: '',
    canActivate: [mainSiteGuard],
    children: [
      { path: 'login', component: LoginComponent },
      { path: 'auth/google/callback', component: AuthGoogleCallbackComponent },
      { path: 'register', component: RegisterComponent },
      { path: 'set-password', component: SetPasswordComponent },
      {
        path: 'account',
        component: AccountComponent,
        title: 'Account Settings',
        canActivate: [authGuard]
      },
      // Has no guard and sets its own title, as it is a "page not found" page for most people. Its
      // children only open for admins. They must not have a title or guard either.
      {
        path: 'admin',
        component: AdminComponent,
        children: [
          { path: '', pathMatch: 'full', component: AdminEventsComponent },
          { path: 'users', component: AdminUsersComponent },
          { path: 'user/:id', component: AdminUserComponent },
          { path: 'run/:id/edit', component: EditEventComponent, data: { admin: true } },
          { path: 'ride/:id/edit', component: RideFormComponent, data: { admin: true } },
          { path: 'padel/:id/edit', component: PadelFormComponent, data: { admin: true } }
        ]
      }
    ]
  },

  // The pages of a sport, which another sport's site doesn't have
  {
    path: '',
    canActivate: [sportGuard],
    data: { sport: 'run' },
    children: [
      {
        path: 'run/create',
        component: CreateEventComponent,
        title: "Create a new event wivvus",
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to create events' }
      },
      {
        path: 'run/:id/edit',
        component: EditEventComponent,
        title: 'Edit Event',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to edit events' }
      },
      {
        path: 'run/:id/review',
        component: EventReviewComponent,
        title: 'Rate this run',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to rate a run' }
      },
      {
        path: 'run/:id',
        component: EventDetailComponent,
        title: 'Event'
      }
    ]
  },
  {
    path: '',
    canActivate: [sportGuard],
    data: { sport: 'ride' },
    children: [
      {
        path: 'ride/create',
        component: RideFormComponent,
        title: 'Create a ride',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to create rides' }
      },
      {
        path: 'ride/:id/edit',
        component: RideFormComponent,
        title: 'Edit ride',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to edit rides' }
      },
      {
        path: 'ride/:id/review',
        component: EventReviewComponent,
        title: 'Rate this ride',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to rate a ride' }
      },
      {
        path: 'ride/:id',
        component: RideDetailComponent,
        title: 'Ride'
      }
    ]
  },
  {
    path: '',
    canActivate: [sportGuard],
    data: { sport: 'padel' },
    children: [
      {
        path: 'padel/create',
        component: PadelFormComponent,
        title: 'Create a padel event',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to create padel events' }
      },
      {
        path: 'padel/:id/edit',
        component: PadelFormComponent,
        title: 'Edit padel event',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to edit padel events' }
      },
      {
        path: 'padel/:id/review',
        component: EventReviewComponent,
        title: 'Rate this padel event',
        canActivate: [authGuard],
        data: { message: 'You need to be logged in to rate a padel event' }
      },
      {
        path: 'padel/:id',
        component: PadelDetailComponent,
        title: 'Padel event'
      }
    ]
  },

  // On every site
  { path: 'cookies', component: CookiesComponent },

  // Short links, only on the sport sites
  { path: ':id', component: EventDetailComponent, title: 'Event', canMatch: [shortLink('run')] },
  { path: ':id', component: RideDetailComponent, title: 'Ride', canMatch: [shortLink('ride')] },
  { path: ':id', component: PadelDetailComponent, title: 'Padel event', canMatch: [shortLink('padel')] },

  // Legacy redirects
  { path: 'events/create', redirectTo: 'run/create', pathMatch: 'full' },
  { path: 'events/:id/edit', redirectTo: 'run/:id/edit', pathMatch: 'full' },
  { path: 'events/:id', redirectTo: 'run/:id', pathMatch: 'full' },

  {
    path: '**',
    component: NotFoundComponent,
    title: 'Page not found'
  }
];