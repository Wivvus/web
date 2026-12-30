// Text for an event's sport-specific details. Each returns '' for details that weren't given.
import { Event, PADEL_LEVELS, RIDE_TYPES } from '../models/event.model';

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

export function formatPadelLevel(event: Event): string {
  return PADEL_LEVELS.find(level => level.value === event.padel?.level)?.label ?? '';
}

export function formatPadelLength(event: Event): string {
  return event.padel?.duration_minutes ? `${event.padel.duration_minutes} min` : '';
}

/** What people pay towards the court. An empty text means that it isn't known, never that there is nothing to pay. */
export function formatCourtCost(event: Event): string {
  switch (event.padel?.court_payment) {
    case false: return 'Nothing to pay';
    case true: return event.padel.court_cost || "Something to pay (the organiser hasn't said how much)";
    default: return '';
  }
}

/** The stats that suit the event's sport, for list cards and map popups. */
export function eventStats(event: Event): string[] {
  if (event.sport === 'padel') return [formatPadelLevel(event), formatPadelLength(event)].filter(Boolean);
  return [
    event.distance_km ? `${event.distance_km} km` : '',
    ...(event.sport === 'ride' ? [formatSpeed(event), formatRideType(event)] : [formatPace(event)]),
  ].filter(Boolean);
}
