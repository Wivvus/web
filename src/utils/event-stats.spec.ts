import { Event, PADEL_LEVELS, PadelDetails, RideDetails } from '../models/event.model';
import { eventStats, formatCourtCost, formatPadelLength, formatPadelLevel } from './event-stats';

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
  const padel = (details?: Partial<PadelDetails>): Event => ({
    ...new Event(), sport: 'padel',
    padel: details && { level: 'all', duration_minutes: 90, court_booked: true, court_payment: false, court_cost: '', ...details },
  });

  it('have texts for the level and length', () => {
    for (const { value, label } of PADEL_LEVELS) expect(formatPadelLevel(padel({ level: value }))).toBe(label);
    expect(formatPadelLength(padel({}))).toBe('90 min');
    expect(formatPadelLevel(padel())).toBe('');
    expect(formatPadelLength(padel())).toBe('');
  });

  it('are the level and length in lists, and nothing that only suits other sports', () => {
    expect(eventStats(padel({ level: 'intermediate' }))).toEqual(['Intermediate', '90 min']);
    expect(eventStats({ ...padel({ court_payment: true, court_cost: '€6 each' }), distance_km: 5, all_paces: true })).toEqual(['All levels', '90 min']);
    expect(eventStats(padel({ level: '', duration_minutes: null }))).toEqual([]);
    expect(eventStats(padel())).toEqual([]);
  });

  it('only say that there is nothing to pay if the organiser did', () => {
    expect(formatCourtCost(padel({ court_payment: false }))).toBe('Nothing to pay');
    expect(formatCourtCost(padel({ court_payment: true, court_cost: '€6 each' }))).toBe('€6 each');
    expect(formatCourtCost(padel({ court_payment: true }))).toBe("Something to pay (the organiser hasn't said how much)");
    expect(formatCourtCost(padel({ court_payment: null }))).toBe('');
    expect(formatCourtCost(padel())).toBe('');
  });
});
