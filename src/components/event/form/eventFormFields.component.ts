import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EVENT_NOUNS, Event, Sport } from '../../../models/event.model';
import { MapComponent, LatLng } from '../../map/map.component';
import { limitError } from '../../../utils/event-limit';
import { eventLocalParts } from '../../../utils/event-time';

/**
 * The form fields shared by all sports. Fields for a particular sport are passed
 * as content and shown between the start time and the location.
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

  readonly nouns = EVENT_NOUNS;
  readonly optionExamples: Record<Sport, string> = {
    run: 'e.g. 5km, 10km, Half marathon…',
    ride: 'e.g. Short route, Long route…',
    padel: 'e.g. Left side, Right side…',
  };

  startDate: string = "";
  startTime: string = "";
  optionTexts: string[] = [];
  @ViewChild('maxAttendees') maxAttendees!: ElementRef<HTMLInputElement>;

  ngOnInit(): void {
    this.optionTexts = (this.event.options || []).map(o => o.text);
    if (this.event.start_time) {
      const { date, time } = eventLocalParts(this.event);
      this.startDate = date;
      this.startTime = time;
      this.onDateTimeChange();
    }
  }

  get options(): string[] {
    return this.optionTexts.map(t => t.trim()).filter(t => t.length > 0);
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
    if (!this.event.start_time_local) return 'Start date and time are required.';
    // Some browsers let people type text here, which then counts as an empty field.
    return limitError(this.maxAttendees.nativeElement.validity.badInput ? NaN : this.event.max_attendees);
  }

  /** Says what happens to the people who joined if the limit is lower than their number. */
  get lowLimitHint(): string {
    const { attendee_count: count, max_attendees: max } = this.event;
    if (!max || max >= count || limitError(max)) return '';
    return `${count} people have already joined. Nobody will be removed, but nobody else can join until there is room.`;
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
}
