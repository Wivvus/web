import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, RouteLines } from '../../../models/event.model';
import { RouteLink } from '../../../utils/route-link';
import { LatLng } from '../../map/map.component';
import { gpxError, gpxUnchanged } from '../routeFile/routeFile.component';
import { RouteLinkComponent } from '../routeLink/routeLink.component';
import { RouteMapComponent } from '../routeMap/routeMap.component';

/** The route section of the ride page: the uploaded route, the link to a route, or both. */
@Component({
  selector: 'ride-route',
  standalone: true,
  imports: [RouteLinkComponent, RouteMapComponent],
  templateUrl: './rideRoute.template.html',
  styleUrl: './rideRoute.style.less'
})
export class RideRouteComponent implements OnInit {
  @Input({ required: true }) event!: Event;
  @Input() link: RouteLink | null = null;

  route?: RouteLines;
  meetingPoint?: LatLng;
  removing = false;
  removed = false;
  removeError = '';
  loginExpired = false;
  /** Set if a removal may or may not have worked. */
  private unknown = false;
  @ViewChild('statusElement') private statusElement!: ElementRef<HTMLElement>;

  constructor(private apiService: ApiService, private authService: AuthService) {}

  ngOnInit(): void {
    this.route = this.event.ride?.route_polyline;
    const location = this.event.location;
    if (location?.lat && location.long) this.meetingPoint = { lat: location.lat, lng: location.long };
  }

  /** Until the ride starts, its form can do this. Afterwards the route can still show where someone lives. */
  get canRemove(): boolean {
    const user = this.authService.getUser();
    return !!this.route && !!user?.db_id && user.db_id === this.event.creator_id && new Date(this.event.start_time) < new Date();
  }

  removeRoute(): void {
    if (this.removing) return;
    if (!this.removeError && !confirm(`Remove the uploaded route from "${this.event.name}"? This cannot be undone.`)) return;
    this.removing = true;
    this.removeError = '';
    this.loginExpired = false;
    this.apiService.deleteGpx(this.event.id).subscribe({
      next: () => {
        this.removing = false;
        this.removed = true;
        this.route = undefined;
        // The button is gone.
        this.statusElement.nativeElement.focus();
      },
      error: err => {
        this.removing = false;
        this.unknown ||= !gpxUnchanged(err);
        if (err.status === 404) {
          this.removeError = 'This ride no longer exists.';
          return;
        }
        this.loginExpired = err.status === 401;
        const reason = this.loginExpired ? 'your login has expired, please log in again' : gpxError(err, false);
        this.removeError = `${this.unknown ? 'The route may still be public' : 'The route was not removed'}: ${reason}.`;
      }
    });
  }

  logIn(): void {
    // The login page sends away anyone who still has a token.
    const message = 'Please log in again to remove the route.';
    this.authService.logout(`/login?returnUrl=${encodeURIComponent(`/ride/${this.event.id}`)}&message=${encodeURIComponent(message)}`);
  }
}
