import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, RIDE_TYPES, RideDetails, RouteLines } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../../event/form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { newCreationKey } from '../../../utils/creation-key';
import { parseRouteLink } from '../../../utils/route-link';
import { isKnownSport } from '../../../utils/sport-filter';
import { gpxError, gpxUnchanged, RouteFileComponent } from '../routeFile/routeFile.component';

/** Creates a ride, or edits an existing one if the route has an ID. In the admin panel that can be anyone's, including a past one. */
@Component({
  selector: 'ride-form',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent, RouteFileComponent],
  templateUrl: './rideForm.template.html',
  styleUrls: ['../../event/form/eventForm.style.less', './rideForm.style.less']
})
export class RideFormComponent implements OnInit, OnDestroy {
  readonly rideTypes = RIDE_TYPES;

  id: number | null = null;
  asAdmin = false;
  event?: Event;
  ride: RideDetails = { avg_speed_kmh: null, all_speeds: false, ride_type: '', elevation_gain_m: null, route_url: '' };
  /** The route from the ride's GPX file, if it had one when it was loaded. */
  storedRoute?: RouteLines;
  /** Set if an upload or removal may or may not have worked. Only a successful one, which leaves the form, settles it. */
  routeUnknown = false;
  detailsMissing = false;
  error: string | null = null;
  loading = false;
  /** Whether the ride is saved and its GPX file is being uploaded or removed. */
  savingRoute = false;
  /** Set if the ride was saved but uploading this file, or removing the saved one, failed. */
  routeError: { message: string, change: File | 'remove' } | null = null;
  submittedDuringCheck = false;
  @ViewChild(EventFormFieldsComponent) fields!: EventFormFieldsComponent;
  @ViewChild(RouteFileComponent) routeFile!: RouteFileComponent;
  private submitted = false;
  private admin = inject(AdminService);
  private destroyRef = inject(DestroyRef);
  private destroyed = false;
  /** What was last saved, to avoid saving the same again when only the GPX file is left. */
  private saved: string | null = null;
  /** Set on the first try and kept for the next ones, as a try that seems to fail may have created the ride. */
  private creationKey?: string;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private apiService: ApiService,
    private authService: AuthService,
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    this.asAdmin = !!this.route.snapshot.data?.['admin'];
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      this.event = new Event();
    } else {
      this.id = Number(id);
      this.load(this.id);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.id !== null || this.submitted || !this.event) return;
    const filledName = !!this.event.name?.trim();
    const filledLocation = !!(this.event.location?.lat && this.event.location?.long);
    const filledTime = !!this.event.start_time_local;
    if (filledName || filledLocation || filledTime) {
      this.metrics.createEventAbandoned({ sport: 'ride', filled_name: filledName, filled_location: filledLocation, filled_time: filledTime });
    }
  }

  load(id: number): void {
    // A late response must not navigate away from the next page.
    this.apiService.getEvent(id, 'ride').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        const isPast = !!event.start_time && new Date(event.start_time) < new Date();
        const user = this.authService.getUser();
        if (!this.asAdmin && (isPast || !user?.db_id || event.creator_id !== user.db_id)) {
          this.router.navigate(['/ride', event.id]);
          return;
        }
        // Saving replaces all the details, so don't allow it without knowing what they are.
        this.detailsMissing = !event.ride;
        if (!event.ride) return;
        const { route_polyline, ...details } = event.ride;
        this.storedRoute = route_polyline;
        // The server uses 0 for values that weren't given.
        this.ride = {
          ...details,
          avg_speed_kmh: event.ride.avg_speed_kmh || null,
          elevation_gain_m: event.ride.elevation_gain_m || null,
        };
        this.event = { ...event, distance_km: event.distance_km || null };
      },
      error: (err) => {
        if (this.asAdmin) {
          this.admin.openList({ message: err.status === 404 ? "We couldn't find that ride." : "Sorry, we couldn't load that ride. Please try again." });
        } else if (isKnownSport(err.error?.sport)) {
          this.router.navigate([`/${err.error.sport}`, id, 'edit'], { replaceUrl: true });
        } else {
          this.router.navigate(['/']);
        }
      }
    });
  }

  /** Saves the ride and then its GPX file, unless that is to be left as it is. */
  onSubmit(leaveRoute = false): void {
    if (!this.event || this.loading) return;
    this.error = this.fields.validate() ?? this.validateRide();
    this.submittedDuringCheck = !this.error && !!this.routeFile.checking;
    if (this.error || this.submittedDuringCheck) return;
    this.routeError = null;
    const ride: RideDetails = {
      ...this.ride,
      avg_speed_kmh: this.ride.all_speeds ? null : this.ride.avg_speed_kmh,
      route_url: this.ride.route_url.trim(),
    };
    const event: Event = { ...this.event, ride, sign_up_options: this.fields.options };
    const rows = [...this.fields.rows];
    // Saving can change the IDs of the options and how many people have them.
    const options = event.sign_up_options.map(({ id, attendee_count, ...option }) => option);
    const contents = JSON.stringify({ ...event, sign_up_options: options });
    this.loading = true;
    if (this.id !== null && contents === this.saved) {
      this.saveRoute(this.id, leaveRoute);
    } else if (this.id === null) {
      this.creationKey ??= newCreationKey();
      this.apiService.createEvent(event, 'ride', this.creationKey).subscribe({
        next: (res) => {
          this.submitted = true;
          this.saved = contents;
          if (!this.destroyed) this.fields.keepSaved(rows, res.event.sign_up_options);
          this.saveRoute(res.event.id, leaveRoute);
        },
        error: (err) => this.onSaveError(err, 'Failed to create ride. Please try again.')
      });
    } else {
      const request = this.asAdmin
        ? this.apiService.updateEventAsAdmin(this.id, event, 'ride')
        : this.apiService.updateEvent(this.id, event, 'ride');
      request.subscribe({
        next: (saved) => {
          if (!this.asAdmin) this.metrics.eventEdited(saved.id, 'ride');
          this.saved = contents;
          if (!this.destroyed) this.fields.keepSaved(rows, saved.sign_up_options);
          this.saveRoute(saved.id, leaveRoute);
        },
        error: (err) => this.onSaveError(err, 'Failed to save changes. Please try again.')
      });
    }
  }

  /** What the ride page will show for the link. */
  get routeLinkHint(): string {
    const link = parseRouteLink(this.ride.route_url);
    if (!link) return '';
    return link.embed
      ? `The ride page will link to this route and offer to show its map from ${link.embed.site}, which only works if the route is public.`
      : 'The ride page will show this link without a map. We can only show maps for links to public Strava routes, RideWithGPS routes and Komoot tours.';
  }

  get skipLabel(): string | null {
    if (this.routeUnknown) return this.routeError?.change === 'remove' ? null : 'Remove any uploaded route';
    return this.storedRoute ? 'Continue without changing the route' : 'Continue without the file';
  }

  /**
   * Gives up on the GPX file, but saves any changes made to the ride since. If the file
   * may have been uploaded, this removes it.
   */
  skipRoute(): void {
    this.routeFile.reset();
    this.onSubmit();
  }

  logInAgain(): void {
    this.logIn('Please log in again to continue with your ride.', this.id);
  }

  goBack(): void {
    this.leave(this.id!);
  }

  private leave(id: number): void {
    if (this.asAdmin) this.admin.openList({ eventId: id });
    else this.router.navigate(['/ride', id]);
  }

  /** Mirrors the API's checks, which have the final say. */
  private validateRide(): string | null {
    const { avg_speed_kmh: speed, all_speeds, ride_type, elevation_gain_m: elevation, route_url } = this.ride;
    if (!all_speeds && speed && (speed < 5 || speed > 60)) return 'Average speed must be between 5 and 60 km/h.';
    if (!ride_type) return 'Please choose a ride type.';
    if (elevation && (elevation < 0 || elevation > 10000)) return 'Elevation gain must be between 0 and 10000 m.';
    if (route_url.trim() && !/^https?:\/\/[^\s/]/i.test(route_url.trim())) return 'Route link must start with http:// or https://.';
    return null;
  }

  /** Uploads or removes the GPX file of the ride, which has just been saved, and opens the ride. */
  private saveRoute(id: number, leaveRoute: boolean): void {
    const change = leaveRoute ? null : this.routeFile.change;
    if (!change) {
      if (!this.destroyed) this.leave(id);
      return;
    }
    this.savingRoute = true;
    const request: Observable<unknown> = change === 'remove'
      ? (this.asAdmin ? this.apiService.deleteGpxAsAdmin(id) : this.apiService.deleteGpx(id))
      : (this.asAdmin ? this.apiService.uploadGpxAsAdmin(id, change) : this.apiService.uploadGpx(id, change));
    request.subscribe({
      next: () => {
        if (!this.destroyed) this.leave(id);
      },
      error: err => {
        if (!this.destroyed) this.onRouteError(err, id, change);
      }
    });
  }

  private onRouteError(err: any, id: number, change: File | 'remove'): void {
    this.loading = false;
    this.savingRoute = false;
    if (this.id === null) {
      // From here on this is an edit, also if the page is reloaded.
      this.id = id;
      this.location.replaceState(`/ride/${id}/edit`);
    }
    if (this.asAdmin && err.status === 403) {
      this.admin.handleRefusal(err);
      return;
    }
    this.routeUnknown ||= !gpxUnchanged(err);
    const removing = change === 'remove';
    let problem = removing ? 'the route was not removed' : 'the route was not uploaded';
    if (this.routeUnknown) problem = removing ? 'a route may still be public' : "we don't know if the route was uploaded";
    if (err.status === 401) {
      const next = this.routeUnknown ? 'to check the route' : removing ? 'to try again' : 'and choose the file again';
      this.logIn(`${this.asAdmin ? 'The' : 'Your'} ride was saved, but ${problem}. Your login has expired: please log in ${next}.`, id);
      return;
    }
    this.routeError = { message: `${this.asAdmin ? 'The' : 'Your'} ride was saved, but ${problem}: ${gpxError(err, !removing)}.`, change };
  }

  /** Logs in again and returns to the form. */
  private logIn(message: string, id: number | null): void {
    if (this.asAdmin) {
      this.admin.logInAgain(message);
      return;
    }
    const returnUrl = id === null ? '/ride/create' : `/ride/${id}/edit`;
    // The login page sends away anyone who still has a token.
    this.authService.logout(`/login?returnUrl=${encodeURIComponent(returnUrl)}&message=${encodeURIComponent(message)}`);
  }

  private onSaveError(err: any, fallback: string): void {
    if (this.destroyed) return;
    this.loading = false;
    if (err.status === 401) {
      this.logIn(`Your login has expired, so your ${this.id === null ? 'ride was' : 'changes were'} not saved. Please log in again.`, this.id);
    } else if (!this.asAdmin || !this.admin.handleRefusal(err)) {
      this.error = err.error?.error || fallback;
    }
  }
}
