import { CURRENCIES, Event, PadelDetails, RideDetails } from '../models/event.model';
import { eventStats, formatCourt, formatPadelLength, formatPadelLevel, formatPadelPrice } from './event-stats';

describe('eventStats', () => {
  const none: RideDetails = { avg_speed_kmh: 0, all_speeds: false, ride_type: '', elevation_gain_m: 0, route_url: '' };
  const run = (fields: Partial<Event>) => eventStats({ ...new Event(), sport: 'run', ...fields });
  const ride = (details?: Partial<RideDetails>, distance_km = 0) =>
    eventStats({ ...new Event(), sport: 'ride', distance_km, ride: details && { ...none, ...details } });

  it('gives the distance and pace of a run', () => {
    expect(run({ distance_km: 10, pace_min_km: 5.5 })).toEqual(['10 km', '5.5 min/km']);
    expect(run({ all_paces: true, pace_min_km: 5 })).toEqual(['All paces welcome']);
  });

  it('gives the distance, speed and type of a ride', () => {
    expect(ride({ avg_speed_kmh: 25, ride_type: 'mtb' }, 62.5)).toEqual(['62.5 km', '25 km/h', 'Mountain bike']);
    expect(ride({ all_speeds: true, avg_speed_kmh: 25 })).toEqual(['All speeds welcome']);
  });

  it('leaves out what was not given', () => {
    expect(run({ distance_km: 0, pace_min_km: 0 })).toEqual([]);
    expect(ride({})).toEqual([]);
    expect(ride(undefined, 40)).toEqual(['40 km']);
  });
});

describe('The details of a padel event', () => {
  const all: Partial<PadelDetails> = { all_levels: true, level_min: null, level_max: null };
  const padel = (details?: Partial<PadelDetails>): Event => ({
    ...new Event(), sport: 'padel',
    padel: details && {
      all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 90,
      court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', price_per_player: 6.5, currency: 'EUR', ...details,
    },
  });
  /** As a reader with this locale sees it. */
  function readIn(locale: string): void {
    const original = Number.prototype.toLocaleString;
    spyOn(Number.prototype, 'toLocaleString').and.callFake(function (this: number, given?: any, options?: any) {
      return original.call(this, given ?? locale, options);
    });
  }

  it('have texts for the level and length', () => {
    readIn('en-GB');
    expect(formatPadelLevel(padel({}))).toBe('3.4 to 3.9');
    expect(formatPadelLevel(padel({ level_min: 1, level_max: 7 }))).toBe('1.0 to 7.0');
    expect(formatPadelLevel(padel({ level_min: 3.5, level_max: 3.5 }))).toBe('3.5');
    expect(formatPadelLevel(padel(all))).toBe('All levels welcome');
    expect(formatPadelLength(padel({}))).toBe('90 min');
    expect(formatPadelLevel(padel())).toBe('');
    expect(formatPadelLength(padel())).toBe('');
  });

  it('are the level and length in lists, and nothing that only suits other sports', () => {
    readIn('en-GB');
    expect(eventStats(padel({}))).toEqual(['Level 3.4–3.9', '90 min']);
    expect(eventStats(padel({ level_min: 3, level_max: 3 }))).toEqual(['Level 3.0', '90 min']);
    expect(eventStats({ ...padel(all), distance_km: 5, all_paces: true })).toEqual(['All levels', '90 min']);
    expect(eventStats(padel())).toEqual([]);
  });

  it('say where the court is', () => {
    expect(formatCourt(padel({}))).toBe('Club Padel Sants, court 3');
    expect(formatCourt(padel({ court_name: '' }))).toBe('Club Padel Sants');
    expect(formatCourt(padel({ court_booked: false, court_venue: '', court_name: '' }))).toBe('Not booked yet');
    expect(formatCourt(padel())).toBe('');
  });

  it("have the price in its own currency, and the reader's format", () => {
    readIn('en-GB');
    expect(formatPadelPrice(padel({}))).toBe('€6.50');
    expect(formatPadelPrice(padel({ price_per_player: 1000, currency: 'GBP' }))).toBe('£1,000.00');
    for (const { value: currency } of CURRENCIES) expect(formatPadelPrice(padel({ currency }))).withContext(currency).toMatch(/^\D+6\.50$/);
  });

  it("use the reader's decimals", () => {
    readIn('es');
    expect(formatPadelLevel(padel({}))).toBe('3,4 to 3,9');
    expect(formatPadelLevel(padel({}), 'en-GB')).toBe('3.4 to 3.9');
    expect(formatPadelPrice(padel({}))).toMatch(/^6,50\s€$/);
  });

  it('only say that there is nothing to pay if a court is booked and the API gave no price', () => {
    expect(formatPadelPrice(padel({ price_per_player: null, currency: '' }))).toBe('Nothing to pay');
    expect(formatPadelPrice(padel({ court_booked: false, price_per_player: null, currency: '' }))).toBe('Unknown price');
    expect(formatPadelPrice(padel({ court_booked: false }))).toBe(formatPadelPrice(padel({})));
    expect(formatPadelPrice(padel({ court_booked: false, price_per_player: undefined }))).toBe('');
    expect(formatPadelPrice(padel())).toBe('');
    expect(formatPadelPrice(padel({ price_per_player: undefined }))).toBe('');
    expect(formatPadelPrice(padel({ currency: '' }))).toBe('6.50');
  });
});
