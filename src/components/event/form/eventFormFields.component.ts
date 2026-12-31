import { ChangeDetectorRef, Component, ElementRef, Input, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EVENT_NOUNS, Event, SignUpOption, Sport, plainOption } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { decimalText, hasMoreDecimals, parseDecimal } from '../../../utils/decimal';
import { limitError } from '../../../utils/event-limit';
import { eventLocalParts } from '../../../utils/event-time';

const MAX_PRICE = 1000;

/** A sign-up option as typed. */
interface OptionRow {
  /** Tells the rows apart, also after others are removed. */
  key: number;
  id: number | null;
  text: string;
  max: string;
  price: string;
  /** How many people have it. */
  people: number;
}

/**
 * The form fields shared by all sports. Fields for a particular sport are passed
 * as content and shown between the start time and the location. Content with an "options"
 * attribute is shown below the sign-up options.
 */
@Component({
  selector: 'event-form-fields',
  standalone: true,
  imports: [CommonModule, FormsModule, MapComponent],
  templateUrl: './eventFormFields.template.html',
  styleUrl: './eventForm.style.less',
  styles: ':host { display: block; }'
})
export class EventFormFieldsComponent implements OnInit {
  @Input({ required: true }) event!: Event;
  @Input() sport: Sport = 'run';
  @Input() mapWidth?: number;
  /** Padel only: what an option without a price means depends on whether a court is booked. */
  @Input() courtBooked: boolean | null = null;

  readonly nouns = EVENT_NOUNS;
  readonly optionExamples: Record<Sport, string> = {
    run: 'e.g. 5km, 10km, Half marathon…',
    ride: 'e.g. Short route, Long route…',
    padel: 'e.g. Left side, Right side…',
  };

  startDate: string = "";
  startTime: string = "";
  /** The sign-up options, of which there is always at least one. */
  rows: OptionRow[] = [];
  @ViewChild('optionsSection') private optionsSection!: ElementRef<HTMLElement>;
  private changes = inject(ChangeDetectorRef);
  private nextKey = 0;
  /** The date, time and location that the event had when the form was opened. Missing for a new event. */
  private savedStart?: string;

  ngOnInit(): void {
    this.rows = this.event.sign_up_options.map(option => this.newRow(option));
    if (this.event.start_time) {
      const { date, time } = eventLocalParts(this.event);
      this.startDate = date;
      this.startTime = time;
      this.savedStart = this.start;
      this.onDateTimeChange();
    }
  }

  /** The sign-up options to send, once they are valid. */
  get options(): SignUpOption[] {
    return this.rows.map(({ id, text, max, price, people }) => ({
      id, text: text.trim(), max_attendees: parseDecimal(max, 0), price_per_player: parseDecimal(price, 2), attendee_count: people,
    }));
  }

  get hasPrices(): boolean {
    return this.sport === 'padel';
  }

  /** Whether the event exists already. The organiser may then have another option than the first. */
  get isEdit(): boolean {
    return !!this.event.id;
  }

  /** What the button says if the only option has no text. */
  get defaultText(): string {
    return `Join this ${this.nouns[this.sport]}`;
  }

  get pin(): LatLng | undefined {
    if (this.event.location?.lat && this.event.location?.long) {
      return { lat: this.event.location.lat, lng: this.event.location.long };
    }
    return undefined;
  }

  /** Returns the first problem with the shared fields, or null if there is none. */
  validate(): string | null {
    if (!this.event.name.trim()) return 'Event name is required.';
    if (!this.event.location.lat || !this.event.location.long) return 'Please pick a location on the map.';
    if (!this.event.start_time_local && this.start !== this.savedStart) return 'Start date and time are required.';
    return this.optionsError();
  }

  private optionsError(): string | null {
    const count = this.rows.length;
    for (const [i, { text, max, price }] of this.rows.entries()) {
      if (count > 1 && !text.trim()) return `Please enter a button text for option ${i + 1}, or remove it.`;
      const error = limitError(parseDecimal(max, 0), i, count) ?? priceError(price, count > 1 ? ` for option ${i + 1}` : '');
      if (error) return error;
    }
    return null;
  }

  /** Whether the event had, or now gets, a choice. */
  get showMoveHint(): boolean {
    return this.isEdit && (this.rows.length > 1 || this.event.sign_up_options.length > 1);
  }

  /** Says what happens to the people who have an option if its limit is lower than their number. */
  lowLimitHint(position: number): string {
    const max = parseDecimal(this.rows[position].max, 0);
    const people = this.rows[position].people + (position === 0 ? this.movedPeople : 0);
    if (max === null || max >= people || limitError(max, position, this.rows.length)) return '';
    const intro = this.rows.length > 1 ? `This option will have ${people} people, more than its maximum.` : `${people} people have already joined.`;
    return `${intro} Nobody will be removed, but nobody else can join until there is room.`;
  }

  /** The people of removed options, who get the first one. */
  private get movedPeople(): number {
    const count = (people: number[]) => people.reduce((total, n) => total + n, 0);
    return count(this.event.sign_up_options.map(option => option.attendee_count)) - count(this.rows.map(row => row.people));
  }

  private get start(): string {
    return JSON.stringify([this.startDate, this.startTime, this.event.location?.lat, this.event.location?.long]);
  }

  onDateTimeChange(): void {
    // Interpreted by the server in the timezone of the event's location. Empty if nothing
    // changed, and then start_time is sent as it was: this has no seconds, and can't tell which one
    // of the hours is meant that repeat when the clocks go back.
    this.event.start_time_local = this.startDate && this.startTime && this.start !== this.savedStart
      ? `${this.startDate}T${this.startTime}`
      : '';
  }

  onLocationPicked(location: LatLng): void {
    this.event.location = { lat: location.lat, long: location.lng };
    this.onDateTimeChange();
  }

  addOption(): void {
    // Now that there is a choice, each option needs a text. This is what the button said until now.
    if (this.rows.length === 1 && !this.rows[0].text.trim()) this.rows[0].text = this.defaultText;
    this.rows.push(this.newRow(plainOption()));
    this.focusAfterChange('.option:last-child .option-text');
  }

  removeOption(index: number): void {
    this.rows.splice(index, 1);
    // Undoes what addOption filled in.
    if (this.rows.length === 1 && this.rows[0].text === this.defaultText) this.rows[0].text = '';
    // The button that had the focus is gone.
    this.focusAfterChange('.btn-add-option');
  }

  trackByKey(_: number, row: OptionRow): number {
    return row.key;
  }

  /**
   * For a form that stays open after saving: gives the options that were sent the IDs that they
   * have now, so that their people keep them if they are reworded next.
   */
  keepSaved(sent: OptionRow[], saved: SignUpOption[]): void {
    this.event.sign_up_options = saved;
    sent.forEach((row, i) => {
      row.id = saved[i].id;
      row.people = saved[i].attendee_count;
    });
  }

  private newRow({ id, text, max_attendees, price_per_player, attendee_count }: SignUpOption): OptionRow {
    return {
      key: this.nextKey++, id, text, max: max_attendees === null ? '' : `${max_attendees}`,
      price: decimalText(price_per_player, 2), people: attendee_count,
    };
  }

  private focusAfterChange(selector: string): void {
    this.changes.detectChanges();
    this.optionsSection.nativeElement.querySelector<HTMLElement>(selector)!.focus();
  }
}

function priceError(text: string, which: string): string | null {
  if (hasMoreDecimals(text, 2)) return `The price per player${which} can only have two decimals, such as 6.50.`;
  const price = parseDecimal(text, 2);
  return price === null || (price > 0 && price <= MAX_PRICE) ? null
    : `The price per player${which} must be a number above 0, up to ${MAX_PRICE}, such as 6.50. You can also leave it empty.`;
}
