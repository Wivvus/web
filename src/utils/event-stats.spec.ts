import { Event, RideDetails } from '../models/event.model';
import { eventStats } from './event-stats';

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
