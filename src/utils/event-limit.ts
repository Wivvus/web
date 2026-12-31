// The limits on how many people can choose each sign-up option. They include the organiser, who
// takes the first option when creating the event.
import { Event, SignUpOption } from '../models/event.model';

const MAX_ATTENDEES = 10000;

/** Whether nobody else can choose this option. Not for past events, as nobody can join them anyway. */
export function isOptionFull(event: Event, { attendee_count: count, max_attendees: max }: SignUpOption): boolean {
  return max !== null && count >= max && !(new Date(event.start_time) < new Date());
}

/** Whether nobody else can join, as every option is full. */
export function isFull(event: Event): boolean {
  return event.sign_up_options.every(option => isOptionFull(event, option));
}

/** For the event page, or '' without a limit. A limit can be lowered below the number of people, who can also come from a removed option. */
export function placesTaken({ attendee_count: count, max_attendees: max }: SignUpOption): string {
  if (max === null) return '';
  return count > max ? `${count} people have joined, and the limit is now ${max}` : `${count} of ${max} places taken`;
}

/** For list cards and map popups. Only gives the total number of places if each free one of them can be taken. */
export function attendance(event: Event): string {
  if (isFull(event)) return 'Full';
  const options = event.sign_up_options;
  const countable = options.every(({ attendee_count: count, max_attendees: max }) => max !== null && count <= max);
  if (!countable) return `${event.attendee_count} attending`;
  return `${event.attendee_count} of ${options.reduce((total, option) => total + option.max_attendees!, 0)} attending`;
}

/**
 * What is wrong with the limit of an option in a form, or null. The first option needs room for
 * someone besides the organiser. Mirrors the API's check, which has the final say.
 */
export function limitError(max: number | null, position: number, options: number): string | null {
  const min = position === 0 ? 2 : 1;
  if (max === null || (Number.isInteger(max) && max >= min && max <= MAX_ATTENDEES)) return null;
  const which = options > 1 ? ` for option ${position + 1}` : '';
  const reason = options > 1 && position === 0 ? ', as the organiser takes the first option' : '';
  return `The maximum number of people${which} must be a whole number between ${min} and 10000, or empty for no limit${reason}.`;
}
