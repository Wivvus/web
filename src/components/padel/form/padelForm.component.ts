import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, PADEL_LEVELS, PadelDetails } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../../event/form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { newCreationKey } from '../../../utils/creation-key';
import { isKnownSport } from '../../../utils/sport-filter';

const MIN_MINUTES = 30;
const MAX_MINUTES = 480;
const MAX_COST_LENGTH = 100;

/** Creates a padel event, or edits an existing one if the route has an ID. In the admin panel that can be anyone's, including a past one. */
@Component({
  selector: 'padel-form',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent],
  templateUrl: './padelForm.template.html',
  styleUrls: ['../../event/form/eventForm.style.less', './padelForm.style.less']
})
export class PadelFormComponent implements OnInit, OnDestroy {
  readonly levels = PADEL_LEVELS;
  readonly minMinutes = MIN_MINUTES;
  readonly maxMinutes = MAX_MINUTES;
  readonly maxCostLength = MAX_COST_LENGTH;

  id: number | null = null;
  event?: Event;
  /** The organiser has to answer the questions about the court, so neither starts with an answer. */
  padel: PadelDetails = { level: '', duration_minutes: null, court_booked: null, court_payment: null, court_cost: '' };
  detailsMissing = false;
  error: string | null = null;
  loading = false;
  @ViewChild(EventFormFieldsComponent) fields!: EventFormFieldsComponent;
  private asAdmin = false;
  private submitted = false;
  private admin = inject(AdminService);
  private destroyRef = inject(DestroyRef);
  private destroyed = false;
  /** Set on the first try and kept for the next ones, as a try that seems to fail may have created the event. */
  private creationKey?: string;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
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
      this.metrics.createEventAbandoned({ sport: 'padel', filled_name: filledName, filled_location: filledLocation, filled_time: filledTime });
    }
  }

  load(id: number): void {
    // A late response must not navigate away from the next page.
    this.apiService.getEvent(id, 'padel').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        const isPast = !!event.start_time && new Date(event.start_time) < new Date();
        const user = this.authService.getUser();
        if (!this.asAdmin && (isPast || !user?.db_id || event.creator_id !== user.db_id)) {
          this.router.navigate(['/padel', event.id]);
          return;
        }
        // Saving replaces all the details, so don't allow it without knowing what they are.
        this.detailsMissing = !event.padel;
        if (!event.padel) return;
        this.padel = { ...event.padel };
        this.event = event;
      },
      error: (err) => {
        if (this.asAdmin) {
          this.admin.openList({ message: err.status === 404 ? "We couldn't find that padel event." : "Sorry, we couldn't load that padel event. Please try again." });
        } else if (isKnownSport(err.error?.sport)) {
          this.router.navigate([`/${err.error.sport}`, id, 'edit'], { replaceUrl: true });
        } else {
          this.router.navigate(['/']);
        }
      }
    });
  }

  onSubmit(): void {
    if (!this.event || this.loading) return;
    this.error = this.fields.validate() ?? this.validatePadel();
    if (this.error) return;
    const padel: PadelDetails = { ...this.padel, court_cost: this.padel.court_payment ? this.padel.court_cost.trim() : '' };
    const event: Event = { ...this.event, padel };
    const options = this.fields.options;
    this.loading = true;
    if (this.id === null) {
      this.creationKey ??= newCreationKey();
      this.apiService.createEvent(event, options, 'padel', this.creationKey).subscribe({
        next: (res) => {
          this.submitted = true;
          this.leave(res.event.id);
        },
        error: (err) => this.onSaveError(err, 'Failed to create padel event. Please try again.')
      });
    } else {
      const request = this.asAdmin
        ? this.apiService.updateEventAsAdmin(this.id, event, options, 'padel')
        : this.apiService.updateEvent(this.id, event, options, 'padel');
      request.subscribe({
        next: (saved) => {
          if (!this.asAdmin) this.metrics.eventEdited(saved.id, 'padel');
          this.leave(saved.id);
        },
        error: (err) => this.onSaveError(err, 'Failed to save changes. Please try again.')
      });
    }
  }

  goBack(): void {
    this.leave(this.id!);
  }

  private leave(id: number): void {
    if (this.destroyed) return;
    if (this.asAdmin) this.admin.openList({ eventId: id });
    else this.router.navigate(['/padel', id]);
  }

  /** Mirrors the API's checks, which have the final say. */
  private validatePadel(): string | null {
    const { level, duration_minutes: minutes, court_booked, court_payment, court_cost } = this.padel;
    if (!level) return 'Please choose a level.';
    if (!Number.isInteger(minutes) || minutes! < MIN_MINUTES || minutes! > MAX_MINUTES) {
      return `Length must be a whole number of minutes between ${MIN_MINUTES} and ${MAX_MINUTES}.`;
    }
    if (court_booked === null) return 'Please say whether a court is booked.';
    if (court_payment === null) return 'Please say whether there is anything to pay towards the court.';
    if (court_payment && [...court_cost.trim()].length > MAX_COST_LENGTH) return `The court cost must be ${MAX_COST_LENGTH} characters or fewer.`;
    return null;
  }

  private onSaveError(err: any, fallback: string): void {
    if (this.destroyed) return;
    this.loading = false;
    if (err.status === 401) {
      this.logInAgain();
    } else if (!this.asAdmin || !this.admin.handleRefusal(err)) {
      this.error = err.error?.error || fallback;
    }
  }

  /** Logs in again and returns to the form. */
  private logInAgain(): void {
    const message = `Your login has expired, so your ${this.id === null ? 'padel event was' : 'changes were'} not saved. Please log in again.`;
    if (this.asAdmin) {
      this.admin.logInAgain(message);
      return;
    }
    const returnUrl = this.id === null ? '/padel/create' : `/padel/${this.id}/edit`;
    // The login page sends away anyone who still has a token.
    this.authService.logout(`/login?returnUrl=${encodeURIComponent(returnUrl)}&message=${encodeURIComponent(message)}`);
  }
}
