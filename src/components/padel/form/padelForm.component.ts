import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { CURRENCIES, Event, PadelDetails } from '../../../models/event.model';
import { EventFormFieldsComponent } from '../../event/form/eventFormFields.component';
import { HeaderComponent } from '../../header/header.component';
import { newCreationKey } from '../../../utils/creation-key';
import { decimalText, hasMoreDecimals, parseDecimal } from '../../../utils/decimal';
import { levelError, parseLevel } from '../../../utils/padel-level';
import { isKnownSport } from '../../../utils/sport-filter';

const MIN_MINUTES = 30;
const MAX_MINUTES = 480;
const MAX_VENUE_LENGTH = 100;
const MAX_COURT_LENGTH = 50;
const MAX_PRICE = 1000;

/** Creates a padel event, or edits an existing one if the route has an ID. In the admin panel that can be anyone's, including a past one. */
@Component({
  selector: 'padel-form',
  standalone: true,
  imports: [CommonModule, FormsModule, EventFormFieldsComponent, HeaderComponent],
  templateUrl: './padelForm.template.html',
  styleUrls: ['../../event/form/eventForm.style.less', './padelForm.style.less']
})
export class PadelFormComponent implements OnInit, OnDestroy {
  readonly minMinutes = MIN_MINUTES;
  readonly maxMinutes = MAX_MINUTES;
  readonly maxVenueLength = MAX_VENUE_LENGTH;
  readonly maxCourtLength = MAX_COURT_LENGTH;
  readonly currencies = CURRENCIES;

  id: number | null = null;
  event?: Event;
  /** The organiser has to answer the questions about the levels and the court, so neither starts with an answer. */
  padel: PadelDetails = {
    all_levels: null, level_min: null, level_max: null, duration_minutes: null,
    court_booked: null, court_venue: '', court_name: '', price_per_player: null, currency: CURRENCIES[0].value,
  };
  /** The levels and the price as typed, which replace those in padel when sending. */
  levelMin = '';
  levelMax = '';
  price = '';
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
        this.padel = { ...event.padel, currency: event.padel.currency || CURRENCIES[0].value };
        this.levelMin = decimalText(event.padel.level_min, 1);
        this.levelMax = decimalText(event.padel.level_max, 1);
        this.price = decimalText(event.padel.price_per_player, 2);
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
    const event: Event = { ...this.event, padel: this.answers };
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
    const { all_levels, duration_minutes: minutes, court_booked, court_venue, court_name } = this.padel;
    if (all_levels === null) return 'Please say which levels are welcome.';
    if (!all_levels) {
      const error = this.validateLevels();
      if (error) return error;
    }
    if (!Number.isInteger(minutes) || minutes! < MIN_MINUTES || minutes! > MAX_MINUTES) {
      return `Length must be a whole number of minutes between ${MIN_MINUTES} and ${MAX_MINUTES}.`;
    }
    if (court_booked === null) return 'Please say whether a court is booked.';
    if (court_booked) {
      if (!court_venue.trim()) return 'Please say where the court is.';
      if ([...court_venue.trim()].length > MAX_VENUE_LENGTH) return `The answer to “Where?” must be ${MAX_VENUE_LENGTH} characters or fewer.`;
      if ([...court_name.trim()].length > MAX_COURT_LENGTH) return `The answer to “Which court?” must be ${MAX_COURT_LENGTH} characters or fewer.`;
    }
    return priceError(this.price);
  }

  private validateLevels(): string | null {
    if (!this.levelMin.trim()) return 'Please enter the lowest level.';
    const lowError = levelError('The lowest level', this.levelMin);
    if (lowError) return lowError;
    if (!this.levelMax.trim()) return 'Please enter the highest level.';
    return levelError('The highest level', this.levelMax)
      ?? (parseLevel(this.levelMin)! > parseLevel(this.levelMax)! ? "The lowest level can't be above the highest level." : null);
  }

  /** The answers to send, without what was typed under an answer that no longer applies. */
  private get answers(): PadelDetails {
    const { all_levels, duration_minutes, court_booked, court_venue, court_name, currency } = this.padel;
    const price_per_player = parseDecimal(this.price, 2);
    return {
      all_levels,
      level_min: all_levels ? null : parseLevel(this.levelMin),
      level_max: all_levels ? null : parseLevel(this.levelMax),
      duration_minutes,
      court_booked,
      court_venue: court_booked ? court_venue.trim() : '',
      court_name: court_booked ? court_name.trim() : '',
      price_per_player,
      currency: price_per_player === null ? '' : currency,
    };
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

function priceError(text: string): string | null {
  if (hasMoreDecimals(text, 2)) return 'The price per player can only have two decimals, such as 6.50.';
  const price = parseDecimal(text, 2);
  return price === null || (price > 0 && price <= MAX_PRICE) ? null
    : `The price per player must be a number above 0, up to ${MAX_PRICE}, such as 6.50. Leave it empty if there is nothing to pay.`;
}
