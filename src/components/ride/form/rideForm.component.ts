import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, RideDetails, RideType } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../../event/form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';

/** Creates a ride, or edits an existing one if the route has an ID. */
@Component({
  selector: 'ride-form',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent],
  templateUrl: './rideForm.template.html',
  styleUrls: ['../../event/form/eventForm.style.less', './rideForm.style.less']
})
export class RideFormComponent implements OnInit, OnDestroy {
  readonly rideTypes: { value: RideType, label: string }[] = [
    { value: 'road', label: 'Road' },
    { value: 'gravel', label: 'Gravel' },
    { value: 'mtb', label: 'Mountain bike' },
    { value: 'social', label: 'Social' },
    { value: 'commute', label: 'Commute' },
  ];

  id: number | null = null;
  event?: Event;
  ride: RideDetails = { avg_speed_kmh: null, all_speeds: false, ride_type: '', elevation_gain_m: null, route_url: '' };
  detailsMissing = false;
  error: string | null = null;
  loading = false;
  @ViewChild(EventFormFieldsComponent) fields!: EventFormFieldsComponent;
  private submitted = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private authService: AuthService,
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      this.event = new Event();
    } else {
      this.id = Number(id);
      this.load(this.id);
    }
  }

  ngOnDestroy(): void {
    if (this.id !== null || this.submitted || !this.event) return;
    const filledName = !!this.event.name?.trim();
    const filledLocation = !!(this.event.location?.lat && this.event.location?.long);
    const filledTime = !!this.event.start_time_local;
    if (filledName || filledLocation || filledTime) {
      this.metrics.createEventAbandoned({ sport: 'ride', filled_name: filledName, filled_location: filledLocation, filled_time: filledTime });
    }
  }

  load(id: number): void {
    this.apiService.getEvent(id, 'ride').subscribe({
      next: event => {
        const isPast = !!event.start_time && new Date(event.start_time) < new Date();
        const user = this.authService.getUser();
        if (isPast || !user?.db_id || event.creator_id !== user.db_id) {
          this.router.navigate(['/ride', event.id]);
          return;
        }
        // Saving replaces all the details, so don't allow it without knowing what they are.
        this.detailsMissing = !event.ride;
        if (!event.ride) return;
        // The server uses 0 for values that weren't given.
        this.ride = {
          ...event.ride,
          avg_speed_kmh: event.ride.avg_speed_kmh || null,
          elevation_gain_m: event.ride.elevation_gain_m || null,
        };
        this.event = { ...event, distance_km: event.distance_km || null };
      },
      error: (err) => {
        if (err.error?.sport === 'run') {
          this.router.navigate(['/run', id, 'edit'], { replaceUrl: true });
        } else {
          this.router.navigate(['/']);
        }
      }
    });
  }

  onSubmit(): void {
    if (!this.event || this.loading) return;
    this.error = this.fields.validate() ?? this.validateRide();
    if (this.error) return;
    const ride: RideDetails = {
      ...this.ride,
      avg_speed_kmh: this.ride.all_speeds ? null : this.ride.avg_speed_kmh,
      route_url: this.ride.route_url.trim(),
    };
    const event: Event = { ...this.event, ride };
    this.loading = true;
    if (this.id === null) {
      this.apiService.createEvent(event, this.fields.options, 'ride').subscribe({
        next: (res) => {
          this.submitted = true;
          this.metrics.eventCreated(res.event.id, 'ride');
          this.router.navigate(['/ride', res.event.id]);
        },
        error: (err) => this.onSaveError(err, 'Failed to create ride. Please try again.')
      });
    } else {
      this.apiService.updateEvent(this.id, event, this.fields.options, 'ride').subscribe({
        next: (saved) => {
          this.metrics.eventEdited(saved.id, 'ride');
          this.router.navigate(['/ride', saved.id]);
        },
        error: (err) => this.onSaveError(err, 'Failed to save changes. Please try again.')
      });
    }
  }

  goBack(): void {
    this.router.navigate(['/ride', this.id]);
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

  private onSaveError(err: any, fallback: string): void {
    this.loading = false;
    if (err.status === 401) {
      this.router.navigate(['/login']);
    } else {
      this.error = err.error?.error || fallback;
    }
  }
}
