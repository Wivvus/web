import { Component, Input, Output, EventEmitter, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventFilters, RIDE_TYPES, RideType, SportFilter } from '../../../models/event.model';
import { decimalText } from '../../../utils/decimal';
import { levelError, parseLevel } from '../../../utils/padel-level';
import { filtersForSport } from '../../../utils/sport-filter';

const LENGTH_MIN = 0;
const LENGTH_MAX = 50;
const PACE_MIN = 3;
const PACE_MAX = 15;
// The speeds a ride can have
const SPEED_MIN = 5;
const SPEED_MAX = 60;

@Component({
  selector: 'event-filters',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './eventFilters.template.html',
  styleUrl: './eventFilters.style.less'
})
export class EventFiltersComponent implements OnInit {
  @Input() floating = false;
  @Input() sport: SportFilter = 'all';
  /** The values to start with, e.g. those chosen before switching between list and map. */
  @Input() filters: EventFilters = {};
  /** Emits all values, including those hidden on the selected tab. */
  @Output() filtersChange = new EventEmitter<EventFilters>();

  readonly lengthMin = LENGTH_MIN;
  readonly lengthMax = LENGTH_MAX;
  readonly paceMin = PACE_MIN;
  readonly paceMax = PACE_MAX;
  readonly speedMin = SPEED_MIN;
  readonly speedMax = SPEED_MAX;
  readonly rideTypes = RIDE_TYPES;

  lengthLow = LENGTH_MIN;
  lengthHigh = LENGTH_MAX;
  paceLow = PACE_MIN;
  paceHigh = PACE_MAX;
  speedLow = SPEED_MIN;
  speedHigh = SPEED_MAX;
  rideType: RideType | '' = '';
  /** As typed. Only a valid level is used. */
  level = '';
  levelProblem: string | null = null;
  dateFrom: string = '';
  collapsed = false;
  private platformId = inject(PLATFORM_ID);

  ngOnInit(): void {
    this.collapsed = isPlatformBrowser(this.platformId) ? window.innerWidth < 768 : false;
    this.show(this.filters);
  }

  get hasActiveFilters(): boolean {
    return Object.keys(filtersForSport(this.values, this.sport)).length > 0;
  }

  get lengthLabel(): string {
    return { all: 'Length', run: 'Run length', ride: 'Ride length', padel: 'Length' }[this.sport];
  }

  trackFill(low: number, high: number, min: number, max: number): string {
    const lo = ((low - min) / (max - min)) * 100;
    const hi = ((high - min) / (max - min)) * 100;
    return `linear-gradient(to right, var(--border) ${lo}%, var(--red) ${lo}%, var(--red) ${hi}%, var(--border) ${hi}%)`;
  }

  onLengthLowChange(): void {
    if (this.lengthLow > this.lengthHigh) this.lengthHigh = this.lengthLow;
    this.apply();
  }

  onLengthHighChange(): void {
    if (this.lengthHigh < this.lengthLow) this.lengthLow = this.lengthHigh;
    this.apply();
  }

  onPaceLowChange(): void {
    if (this.paceLow > this.paceHigh) this.paceHigh = this.paceLow;
    this.apply();
  }

  onPaceHighChange(): void {
    if (this.paceHigh < this.paceLow) this.paceLow = this.paceHigh;
    this.apply();
  }

  onSpeedLowChange(): void {
    if (this.speedLow > this.speedHigh) this.speedHigh = this.speedLow;
    this.apply();
  }

  onSpeedHighChange(): void {
    if (this.speedHigh < this.speedLow) this.speedLow = this.speedHigh;
    this.apply();
  }

  /** Someone who enters a wrong level sees the events for any level, and why. */
  onLevelChange(): void {
    this.levelProblem = levelError('Your level', this.level);
    this.apply();
  }

  apply(): void {
    this.filtersChange.emit(this.values);
  }

  clear(): void {
    this.show({});
    this.apply();
  }

  private get values(): EventFilters {
    const f: EventFilters = {};
    if (this.lengthLow > LENGTH_MIN) f.minLength = this.lengthLow;
    if (this.lengthHigh < LENGTH_MAX) f.maxLength = this.lengthHigh;
    if (this.paceLow > PACE_MIN) f.minPace = this.paceLow;
    if (this.paceHigh < PACE_MAX) f.maxPace = this.paceHigh;
    if (this.speedLow > SPEED_MIN) f.minSpeed = this.speedLow;
    if (this.speedHigh < SPEED_MAX) f.maxSpeed = this.speedHigh;
    if (this.rideType) f.rideType = this.rideType;
    const level = levelError('', this.level) ? null : parseLevel(this.level);
    if (level) f.level = level;
    if (this.dateFrom) f.dateFrom = this.dateFrom;
    return f;
  }

  private show(f: EventFilters): void {
    this.lengthLow = f.minLength ?? LENGTH_MIN;
    this.lengthHigh = f.maxLength ?? LENGTH_MAX;
    this.paceLow = f.minPace ?? PACE_MIN;
    this.paceHigh = f.maxPace ?? PACE_MAX;
    this.speedLow = f.minSpeed ?? SPEED_MIN;
    this.speedHigh = f.maxSpeed ?? SPEED_MAX;
    this.rideType = f.rideType ?? '';
    this.level = decimalText(f.level, 1);
    this.levelProblem = null;
    this.dateFrom = f.dateFrom ?? '';
  }
}
