// Text for an event's sport-specific details. Each returns '' for details that weren't given.
import { Event, RIDE_TYPES, SignUpOption } from '../models/event.model';

export function formatPace(event: Event): string {
  if (event.all_paces) return 'All paces welcome';
  return event.pace_min_km ? `${event.pace_min_km} min/km` : '';
}

export function formatSpeed(event: Event): string {
  if (event.ride?.all_speeds) return 'All speeds welcome';
  return event.ride?.avg_speed_kmh ? `${event.ride.avg_speed_kmh} km/h` : '';
}

export function formatRideType(event: Event): string {
  return RIDE_TYPES.find(type => type.value === event.ride?.ride_type)?.label ?? '';
}

/** In the reader's number format, unless there is a locale. */
export function formatPadelLevel(event: Event, locale?: string): string {
  return event.padel?.all_levels ? 'All levels welcome' : levelRange(event, ' to ', locale);
}

/** For list cards and map popups. */
function shortPadelLevel(event: Event): string {
  if (event.padel?.all_levels) return 'All levels';
  const range = levelRange(event, '–');
  return range && `Level ${range}`;
}

function levelRange(event: Event, separator: string, locale?: string): string {
  const { level_min: min, level_max: max } = event.padel ?? {};
  if (min == null || max == null) return '';
  const format = (level: number) => level.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return min === max ? format(min) : format(min) + separator + format(max);
}

export function formatPadelLength(event: Event): string {
  return event.padel?.duration_minutes ? `${event.padel.duration_minutes} min` : '';
}

export function formatCourt({ padel }: Event): string {
  if (!padel) return '';
  return padel.court_booked ? [padel.court_venue, padel.court_name].filter(Boolean).join(', ') : 'Not booked yet';
}

/** What a sign-up option costs. Without a court, no price means that the organiser may not know it yet. An empty text means that the details couldn't be loaded. */
export function formatPadelPrice({ padel }: Event, { price_per_player: price }: SignUpOption): string {
  if (!padel) return '';
  if (price === null) return padel.court_booked ? 'Nothing to pay' : 'Unknown price';
  if (!price) return '';
  const { currency } = padel;
  try {
    return price.toLocaleString(undefined, { style: 'currency', currency });
  } catch {
    // Not a currency.
    return `${price.toFixed(2)} ${currency}`.trim();
  }
}

/** The stats that suit the event's sport, for list cards and map popups. */
export function eventStats(event: Event): string[] {
  if (event.sport === 'padel') return [shortPadelLevel(event), formatPadelLength(event)].filter(Boolean);
  return [
    event.distance_km ? `${event.distance_km} km` : '',
    ...(event.sport === 'ride' ? [formatSpeed(event), formatRideType(event)] : [formatPace(event)]),
  ].filter(Boolean);
}
