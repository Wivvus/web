import { Routes } from '@angular/router';
import { LoginComponent } from '../components/login/login.component';
import { AuthGoogleCallbackComponent } from '../components/auth-google-callback/authGoogleCallback.component';
import { RegisterComponent } from '../components/register/register.component';
import { SetPasswordComponent } from '../components/set-password/setPassword.component';
import { authGuard } from '../guards/auth/auth.guard';
import { EventsListComponent } from '../components/event/list/eventsList.component';
import { CreateEventComponent } from '../components/event/create/createEvent.component';
import { EventDetailComponent } from '../components/event/detail/eventDetail.component';
import { EditEventComponent } from '../components/event/edit/editEvent.component';
import { AccountComponent } from '../components/account/account.component';
import { NotFoundComponent } from '../components/not-found/notFound.component';
import { EventReviewComponent } from '../components/event/review/eventReview.component';
import { RideDetailComponent } from '../components/ride/detail/rideDetail.component';
import { RideFormComponent } from '../components/ride/form/rideForm.component';

export const routes: Routes = [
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
    data: { sport: 'run', message: 'You need to be logged in to rate a run' }
  },
  {
    path: 'run/:id',
    component: EventDetailComponent,
    title: 'Event'
  },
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
    data: { sport: 'ride', message: 'You need to be logged in to rate a ride' }
  },
  {
    path: 'ride/:id',
    component: RideDetailComponent,
    title: 'Ride'
  },

  // Legacy redirects
  { path: 'events/create', redirectTo: 'run/create', pathMatch: 'full' },
  { path: 'events/:id/edit', redirectTo: 'run/:id/edit', pathMatch: 'full' },
  { path: 'events/:id', redirectTo: 'run/:id', pathMatch: 'full' },

  {
    path: '', 
    component: EventsListComponent, 
    title: "Come to events wivvus" 
  },

  {
    path: '**',
    component: NotFoundComponent,
    title: 'Page not found'
  }
];