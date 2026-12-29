// The limit on how many people can join an event. Limits include the organiser.
import { Event } from '../models/event.model';

export const MIN_ATTENDEES = 2;
export const MAX_ATTENDEES = 10000;

/** Whether nobody else can join. Past events are never full, as nobody can join them anyway. */
export function isFull(event: Event): boolean {
  return !!event.max_attendees && event.attendee_count >= event.max_attendees
    && !(new Date(event.start_time) < new Date());
}

/** For the event page, or '' without a limit. A limit can be lowered below the number of people who joined. */
export function placesTaken({ attendee_count: count, max_attendees: max }: Event): string {
  if (!max) return '';
  return count > max ? `${count} people have joined, and the limit is now ${max}` : `${count} of ${max} places taken`;
}

/** For list cards and map popups. */
export function attendance(event: Event): string {
  const { attendee_count: count, max_attendees: max } = event;
  if (isFull(event)) return 'Full';
  return max && count <= max ? `${count} of ${max} attending` : `${count} attending`;
}

/** What is wrong with a limit in a form, or null. Mirrors the API's check, which has the final say. */
export function limitError(max: number | null | undefined): string | null {
  if (max == null || (Number.isInteger(max) && max >= MIN_ATTENDEES && max <= MAX_ATTENDEES)) return null;
  return 'The maximum number of people must be a whole number between 2 and 10,000, or empty for no limit.';
}
