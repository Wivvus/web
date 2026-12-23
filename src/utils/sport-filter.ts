import { Event, EventFilters, SportFilter } from '../models/event.model';

/** Reads the sport from the URL. Anything unknown means all sports. */
export function parseSportFilter(value: string | null): SportFilter {
  return value === 'run' || value === 'ride' ? value : 'all';
}

/**
 * Leaves out the filters that aren't offered for the selected sport. The API
 * would otherwise still apply them to their own sport on a combined listing.
 */
export function filtersForSport(filters: EventFilters, sport: SportFilter): EventFilters {
  const result = { ...filters };
  if (sport !== 'run') {
    delete result.minPace;
    delete result.maxPace;
  }
  if (sport !== 'ride') {
    delete result.minSpeed;
    delete result.maxSpeed;
    delete result.rideType;
  }
  return result;
}

export function eventsOfSport(events: Event[], sport: SportFilter): Event[] {
  return sport === 'all' ? events : events.filter(event => (event.sport ?? 'run') === sport);
}
