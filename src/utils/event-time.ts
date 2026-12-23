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

/** Wall-clock date ("YYYY-MM-DD") and time ("HH:MM") of the event in its own timezone. */
export function eventLocalParts(event: Timed): { date: string; time: string } {
  if (!event.start_time) return { date: '', time: '' };
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz(event) }).formatToParts(new Date(event.start_time));
  } catch {
    parts = new Intl.DateTimeFormat('en-US', opts).formatToParts(new Date(event.start_time));
  }
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}
