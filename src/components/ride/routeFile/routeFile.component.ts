import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { Event, GpxSummary, RideDetails, RouteLines } from '../../../models/event.model';
import { RouteMapComponent } from '../routeMap/routeMap.component';

/** The API's limit. */
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const TOO_LARGE = 'GPX file must be 5 MB or smaller';
const UNKNOWN = "We don't know which route this ride has now, if any.";

/**
 * Chooses the GPX file of a ride's route. Nothing is saved here: the form applies the
 * change after saving the ride.
 */
@Component({
  selector: 'route-file',
  standalone: true,
  imports: [CommonModule, RouteMapComponent],
  templateUrl: './routeFile.template.html',
  styleUrls: ['../../event/form/eventForm.style.less', './routeFile.style.less']
})
export class RouteFileComponent implements OnDestroy {
  /** The distance is filled in from the file. */
  @Input({ required: true }) event!: Event;
  /** The elevation is filled in from the file. */
  @Input({ required: true }) ride!: RideDetails;
  /** The route from the saved ride's file, if it already has one. */
  @Input() stored?: RouteLines;
  /**
   * Whether an upload or removal may or may not have worked. From then on, a file is
   * either uploaded or removed when saving, so that no route stays public unnoticed.
   */
  @Input() unknown = false;
  @Input() disabled = false;
  @Output() logIn = new EventEmitter<void>();

  /** The name of the file being checked. */
  checking: string | null = null;
  choice: { file: File, summary: GpxSummary } | null = null;
  error: string | null = null;
  loginExpired = false;
  filled = '';
  private removing = false;
  private check?: Subscription;
  @ViewChild('statusElement') private statusElement!: ElementRef<HTMLElement>;

  constructor(private apiService: ApiService) {}

  ngOnDestroy(): void {
    this.check?.unsubscribe();
  }

  /** What to do once the ride has been saved: upload this file, remove the saved one, or nothing. */
  get change(): File | 'remove' | null {
    return this.choice?.file ?? (this.removing || this.unknown ? 'remove' : null);
  }

  /** The route that the ride will have after saving, if that is known. */
  get preview(): RouteLines | undefined {
    return this.choice?.summary.polyline ?? (this.change ? undefined : this.stored);
  }

  get status(): string {
    if (this.checking) return `Checking ${this.checking}…`;
    if (this.choice) {
      const { file, summary } = this.choice;
      const elevation = summary.elevation_gain_m ? `${summary.elevation_gain_m} m elevation` : 'no elevation found';
      const outcome = this.unknown ? `${UNKNOWN} This file will be uploaded when you save.`
        : this.stored ? 'It will replace the current route when you save.' : 'It will be uploaded when you save the ride.';
      return `${file.name}: ${summary.distance_km} km, ${elevation}. ${outcome} ${this.filled}`.trim();
    }
    if (this.unknown) return `${UNKNOWN} Any uploaded route will be removed when you save.`;
    if (this.removing) return 'The uploaded route will be removed when you save.';
    return this.stored ? 'This ride has an uploaded route.' : 'No file chosen.';
  }

  get chooseLabel(): string {
    if (this.choice) return 'Choose another file';
    return this.stored && !this.unknown ? 'Replace route' : 'Choose GPX file';
  }

  get discardLabel(): string | null {
    if (this.checking) return 'Cancel';
    if (this.unknown) return this.choice ? 'Remove any uploaded route' : null;
    if (this.change) return this.stored ? 'Keep current route' : 'Remove file';
    return this.stored ? 'Remove route' : null;
  }

  /** The file's numbers that differ from the ones in the form, e.g. "40.2 km and 350 m". */
  get unusedNumbers(): string {
    if (!this.choice) return '';
    const { distance_km: distance, elevation_gain_m: elevation } = this.choice.summary;
    const numbers = [];
    if (distance && distance !== this.event.distance_km) numbers.push(`${distance} km`);
    if (elevation && elevation !== this.ride.elevation_gain_m) numbers.push(`${elevation} m`);
    return numbers.join(' and ');
  }

  onFilePicked(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // so that choosing the same file again is noticed
    if (!file) return;
    this.checkFile(file);
    this.focusStatus();
  }

  useNumbers(): void {
    this.fill(true);
    this.focusStatus();
  }

  /** Cancels the check, undoes the pending change or removes the saved route, in that order. */
  discard(): void {
    if (this.checking) {
      this.check?.unsubscribe();
      this.checking = null;
    } else if (this.change) {
      this.reset();
    } else {
      this.removing = true;
    }
    this.clearError();
    this.focusStatus();
  }

  /** Forgets the pending change. If it isn't known what is stored, any route will be removed. */
  reset(): void {
    this.choice = null;
    this.removing = false;
  }

  /** An earlier choice is kept until the new file turns out to be good. */
  private checkFile(file: File): void {
    this.clearError();
    if (file.size > MAX_FILE_SIZE) {
      this.error = this.describeError(file, TOO_LARGE);
      return;
    }
    this.checking = file.name;
    this.check = this.apiService.parseGpx(file).subscribe({
      next: summary => {
        this.checking = null;
        this.choice = { file, summary };
        this.fill(false);
      },
      error: err => {
        this.checking = null;
        this.loginExpired = err.status === 401;
        this.error = this.loginExpired
          ? 'Your login has expired, so the file was not checked. If you log in again, unsaved changes to this ride will be lost.'
          : this.describeError(file, gpxError(err));
      }
    });
  }

  private clearError(): void {
    this.error = null;
    this.loginExpired = false;
  }

  private describeError(file: File, reason: string): string {
    const kept = this.choice ? ` ${this.choice.file.name} is still chosen.` : '';
    return `${file.name} was not added: ${reason}.${kept}`;
  }

  /** The server uses 0 for values that it doesn't know. */
  private fill(overwrite: boolean): void {
    const { distance_km: distance, elevation_gain_m: elevation } = this.choice!.summary;
    const filled = [];
    if (distance && (overwrite || isEmpty(this.event.distance_km))) {
      this.event.distance_km = distance;
      filled.push('distance');
    }
    if (elevation && (overwrite || isEmpty(this.ride.elevation_gain_m))) {
      this.ride.elevation_gain_m = elevation;
      filled.push('elevation');
    }
    this.filled = filled.length ? `The ${filled.join(' and ')} above ${filled.length > 1 ? 'were' : 'was'} filled in from the file.` : '';
  }

  /** The button that was pressed may be gone. */
  private focusStatus(): void {
    this.statusElement.nativeElement.focus();
  }
}

/** Why a request about a GPX file failed, without a full stop. */
export function gpxError(err: any, sentFile = true): string {
  // Browsers also report 0 if the file has changed since it was chosen.
  if (err.status === 0) return `please check your connection and try again${sentFile ? ', or choose the file again' : ''}`;
  return err.error?.error || (err.status === 413 ? TOO_LARGE : 'something went wrong, please try again');
}

/**
 * Whether a failed upload or removal left the ride's route as it was. Only these responses
 * from the API itself mean that. After other errors, such as a lost connection to its
 * database, the change may have been made.
 */
export function gpxUnchanged(err: any): boolean {
  return typeof err.error?.error === 'string' && (err.status < 500 || err.status === 503);
}

function isEmpty(value: number | null): boolean {
  return value === null || value === undefined;
}
