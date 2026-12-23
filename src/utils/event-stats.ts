// Text for an event's sport-specific details. Each returns '' for details that weren't given.
import { Event, RIDE_TYPES } from '../models/event.model';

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

/** The stats that suit the event's sport, for list cards and map popups. */
export function eventStats(event: Event): string[] {
  return [
    event.distance_km ? `${event.distance_km} km` : '',
    ...(event.sport === 'ride' ? [formatSpeed(event), formatRideType(event)] : [formatPace(event)]),
  ].filter(Boolean);
}
