import { Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { eventLocalParts } from '../../../utils/event-time';

@Component({
  selector: 'edit-event',
  standalone: true,
  imports: [CommonModule, FormsModule, MapComponent, HeaderComponent],
  templateUrl: './editEvent.template.html',
  styleUrl: './editEvent.style.less'
})
export class EditEventComponent implements OnInit, OnDestroy {
  event?: Event;
  startDate: string = "";
  startTime: string = "";
  error: string | null = null;
  loading = false;
  optionTexts: string[] = [];
  private destroyRef = inject(DestroyRef);
  private destroyed = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private authService: AuthService,
    private metrics: MetricsService
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    // A late response must not navigate away from the next page.
    this.apiService.getEvent(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        if (event.start_time && new Date(event.start_time) < new Date()) {
          this.router.navigate(['/run', event.id]);
          return;
        }
        const user = this.authService.getUser();
        if (!user?.db_id || event.creator_id !== user.db_id) {
          this.router.navigate(['/run', event.id]);
          return;
        }
        this.event = event;
        this.optionTexts = (event.options || []).map(o => o.text);
        if (event.start_time) {
          const { date, time } = eventLocalParts(event);
          this.startDate = date;
          this.startTime = time;
          this.event.start_time_local = `${date}T${time}`;
        }
      },
      error: () => this.router.navigate(['/'])
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  get pin(): LatLng | undefined {
    if (this.event?.location?.lat && this.event?.location?.long) {
      return { lat: this.event.location.lat, lng: this.event.location.long };
    }
    return undefined;
  }

  onDateTimeChange(): void {
    if (this.event) {
      // Interpreted by the server in the timezone of the event's location.
      this.event.start_time_local = this.startDate && this.startTime
        ? `${this.startDate}T${this.startTime}`
        : '';
    }
  }

  onLocationPicked(location: LatLng): void {
    if (this.event) {
      this.event.location = { lat: location.lat, long: location.lng };
    }
  }

  addOption(): void {
    this.optionTexts.push('');
  }

  removeOption(index: number): void {
    this.optionTexts.splice(index, 1);
  }

  trackByIndex(index: number): number {
    return index;
  }

  onSubmit(): void {
    if (!this.event) return;
    this.error = null;
    if (!this.event.name.trim()) { this.error = 'Event name is required.'; return; }
    if (!this.event.location.lat || !this.event.location.long) { this.error = 'Please pick a location on the map.'; return; }
    if (!this.event.start_time_local) { this.error = 'Start date and time are required.'; return; }
    const options = this.optionTexts.map(t => t.trim()).filter(t => t.length > 0);
    this.loading = true;
    this.apiService.updateEvent(this.event.id, this.event, options).subscribe({
      next: () => {
        this.metrics.eventEdited(this.event!.id);
        if (this.destroyed) return;
        this.router.navigate(['/run', this.event!.id]);
      },
      error: (err) => {
        if (this.destroyed) return;
        this.loading = false;
        if (err.status === 401) {
          this.router.navigate(['/login']);
        } else {
          this.error = err.error?.error || 'Failed to save changes. Please try again.';
        }
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/run', this.event!.id]);
  }
}
