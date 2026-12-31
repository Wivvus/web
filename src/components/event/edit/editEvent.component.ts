import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { isKnownSport } from '../../../utils/sport-filter';

/** Edits a run. In the admin panel this can be anyone's, including a past one. */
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
  private admin = inject(AdminService);
  private asAdmin = false;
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
    this.asAdmin = !!this.route.snapshot.data?.['admin'];
    const id = Number(this.route.snapshot.paramMap.get('id'));
    // A late response must not navigate away from the next page.
    this.apiService.getEvent(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        if (this.asAdmin) {
          this.event = event;
          return;
        }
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
        if (this.asAdmin) {
          this.admin.openList({ message: err.status === 404 ? "We couldn't find that run." : "Sorry, we couldn't load that run. Please try again." });
        } else if (isKnownSport(err.error?.sport)) {
          this.router.navigate([`/${err.error.sport}`, id, 'edit'], { replaceUrl: true });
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
    const { id } = this.event;
    const event: Event = { ...this.event, sign_up_options: this.fields.options };
    const request = this.asAdmin
      ? this.apiService.updateEventAsAdmin(id, event, 'run')
      : this.apiService.updateEvent(id, event);
    request.subscribe({
      next: () => {
        if (!this.asAdmin) this.metrics.eventEdited(id, 'run');
        if (this.destroyed) return;
        this.goBack();
      },
      error: (err) => {
        if (this.destroyed) return;
        this.loading = false;
        if (this.asAdmin && this.admin.handleRefusal(err, 'Your login has expired, so your changes were not saved. Please log in again.')) return;
        if (err.status === 401) {
          this.router.navigate(['/login']);
        } else {
          this.error = err.error?.error || 'Failed to save changes. Please try again.';
        }
      }
    });
  }

  goBack(): void {
    if (this.asAdmin) {
      this.admin.openList({ eventId: this.event!.id });
      return;
    }
    this.router.navigate(['/run', this.event!.id]);
  }
}
