import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Event } from '../../../models/event.model';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../services/api/api.service';
import { Router } from '@angular/router';
import { MapComponent, LatLng } from '../../map/map.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { newCreationKey } from '../../../utils/creation-key';

@Component({
  selector: 'create-event',
  standalone: true,
  imports: [CommonModule, FormsModule, MapComponent, HeaderComponent],
  templateUrl: "./createEvent.template.html",
  styleUrl: "./createEvent.style.less"
})
export class CreateEventComponent implements OnDestroy {
    event: Event = new Event();
    startDate: string = "";
    startTime: string = "";
    error: string | null = null;
    loading = false;
    optionTexts: string[] = [];
    private submitted = false;
    /** Set on the first try and kept for the next ones, as a try that seems to fail may have created the event. */
    private creationKey?: string;

    constructor(
        private apiService: ApiService,
        private router: Router,
        private metrics: MetricsService
    ) {}

    ngOnDestroy(): void {
        const filledName = !!this.event.name?.trim();
        const filledLocation = !!(this.event.location?.lat && this.event.location?.long);
        const filledTime = !!this.event.start_time_local;
        const touched = filledName || filledLocation || filledTime;
        if (!this.submitted && touched) {
            this.metrics.createEventAbandoned({ filled_name: filledName, filled_location: filledLocation, filled_time: filledTime });
        }
    }

    goHome(): void {
        this.router.navigate(['/']);
    }

    onDateTimeChange(): void {
        // Interpreted by the server in the timezone of the event's location.
        this.event.start_time_local = this.startDate && this.startTime
            ? `${this.startDate}T${this.startTime}`
            : '';
    }

    onLocationPicked(location: LatLng): void {
        this.event.location = { lat: location.lat, long: location.lng };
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
        this.error = null;
        if (!this.event.name.trim()) { this.error = 'Event name is required.'; return; }
        if (!this.event.location.lat || !this.event.location.long) { this.error = 'Please pick a location on the map.'; return; }
        if (!this.event.start_time_local) { this.error = 'Start date and time are required.'; return; }
        const options = this.optionTexts.map(t => t.trim()).filter(t => t.length > 0);
        this.loading = true;
        this.creationKey ??= newCreationKey();
        this.apiService.createEvent(this.event, options, this.creationKey).subscribe({
            next: (created: any) => {
                this.submitted = true;
                this.metrics.eventCreated(created.event.id);
                this.router.navigate(['/']);
            },
            error: (err) => {
                this.loading = false;
                if (err.status === 401) {
                    this.router.navigate(['/login']);
                } else {
                    this.error = err.error?.error || 'Failed to create event. Please try again.';
                }
            }
        });
    }
}
