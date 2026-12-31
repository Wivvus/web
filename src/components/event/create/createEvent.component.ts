import { Component, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Event } from '../../../models/event.model';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../services/api/api.service';
import { Router } from '@angular/router';
import { EventFormFieldsComponent } from '../form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { newCreationKey } from '../../../utils/creation-key';

@Component({
  selector: 'create-event',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent],
  templateUrl: "./createEvent.template.html",
  styleUrls: ["../form/eventForm.style.less", "./createEvent.style.less"]
})
export class CreateEventComponent implements OnDestroy {
    event: Event = new Event();
    error: string | null = null;
    loading = false;
    @ViewChild(EventFormFieldsComponent) fields!: EventFormFieldsComponent;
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
            this.metrics.createEventAbandoned({ sport: 'run', filled_name: filledName, filled_location: filledLocation, filled_time: filledTime });
        }
    }

    goHome(): void {
        this.router.navigate(['/']);
    }

    onSubmit(): void {
        this.error = this.fields.validate();
        if (this.error) return;
        this.loading = true;
        this.creationKey ??= newCreationKey();
        this.apiService.createEvent({ ...this.event, sign_up_options: this.fields.options }, 'run', this.creationKey).subscribe({
            next: () => {
                this.submitted = true;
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
