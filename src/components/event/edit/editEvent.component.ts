import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';

@Component({
  selector: 'edit-event',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent],
  templateUrl: './editEvent.template.html',
  styleUrls: ['../form/eventForm.style.less', './editEvent.style.less']
})
export class EditEventComponent implements OnInit, OnDestroy {
  event?: Event;
  error: string | null = null;
  loading = false;
  @ViewChild(EventFormFieldsComponent) fields!: EventFormFieldsComponent;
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
      },
      error: (err) => {
        if (err.error?.sport === 'ride') {
          this.router.navigate(['/ride', id, 'edit'], { replaceUrl: true });
        } else {
          this.router.navigate(['/']);
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  onSubmit(): void {
    if (!this.event) return;
    this.error = this.fields.validate();
    if (this.error) return;
    this.loading = true;
    this.apiService.updateEvent(this.event.id, this.event, this.fields.options).subscribe({
      next: () => {
        this.metrics.eventEdited(this.event!.id, 'run');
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
