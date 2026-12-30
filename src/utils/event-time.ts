// Helpers for showing an event's start time in the event's own timezone,
// regardless of where the viewer (or the server, during SSR) happens to be.

interface Timed {
  start_time: string;
  timezone?: string;
}

function tz(event: Timed): string | undefined {
  return event.timezone || undefined;
}

function format(event: Timed, locale: string | undefined, opts: Intl.DateTimeFormatOptions): string {
  if (!event.start_time) return '';
  const date = new Date(event.start_time);
  try {
    return date.toLocaleString(locale, { ...opts, timeZone: tz(event) });
  } catch {
    // Unknown timezone in this runtime — fall back to the default zone.
    return date.toLocaleString(locale, opts);
  }
}

export function formatEventDate(
  event: Timed,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  locale?: string,
): string {
  return format(event, locale, opts);
}

export function formatEventTime(event: Timed, locale?: string): string {
  return format(event, locale, { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
}

export function formatEventDateTime(event: Timed, locale?: string): string {
  return format(event, locale, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  });
}

/**
 * When an event of this length ends, in the format of start_time: on the clock of the event's own
 * timezone, with its offset at that moment. Empty if the start, length or timezone isn't known.
 */
export function eventEndTime(event: Timed, minutes: number | null | undefined): string {
  if (!event.start_time || !event.timezone || !minutes) return '';
  const end = new Date(new Date(event.start_time).getTime() + minutes * 60 * 1000);
  try {
    // Swedish dates are in this format, but with a space, such as "2027-01-09 11:00:00".
    return end.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'medium', timeZone: event.timezone })
      .replace(' ', 'T') + utcOffset(end, event.timezone);
  } catch {
    // Unknown timezone in this runtime.
    return '';
  }
}

/** Such as "+01:00", or "Z" for UTC, which is "GMT" in some browsers and "GMT+00:00" in others. */
function utcOffset(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' }).formatToParts(date);
  return parts.find(part => part.type === 'timeZoneName')!.value.replace(/^GMT(\+00:00)?/, '') || 'Z';
}

/**
 * Wall-clock date ("YYYY-MM-DD") and time ("HH:MM") of the event in its own timezone. The API sends
 * start_time on that clock, with its offset, and the browser's timezone rules can be out of date.
 */
export function eventLocalParts(event: Timed): { date: string; time: string } {
  return { date: event.start_time.slice(0, 10), time: event.start_time.slice(11, 16) };
}
