import { Event, EventFilters, SPORTS, Sport, SportFilter } from '../models/event.model';

/** Reads the sport from the URL. Anything unknown means all sports. */
export function parseSportFilter(value: string | null): SportFilter {
  return isKnownSport(value) ? value : 'all';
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
  if (sport === 'padel') {
    // Padel has no distance.
    delete result.minLength;
    delete result.maxLength;
  } else {
    delete result.level;
  }
  return result;
}

export function eventsOfSport(events: Event[], sport: SportFilter): Event[] {
  return sport === 'all' ? events : events.filter(event => (event.sport ?? 'run') === sport);
}

export function isKnownSport(value: unknown): value is Sport {
  return SPORTS.some(sport => sport === value);
}

/**
 * Leaves out events of sports that this version of the website doesn't know, which it can't show.
 * The API has them when a page was opened before a new sport was released, or after going back to
 * an older version of the website.
 */
export function knownEvents<T extends { sport?: string }>(events: T[]): T[] {
  return events.filter(event => isKnownSport(event.sport ?? 'run'));
}
