import { Event, EventFilters } from '../models/event.model';
import { eventsOfSport, filtersForSport, knownEvents, parseSportFilter } from './sport-filter';

describe('sport filter', () => {
  it('falls back to all sports', () => {
    expect(['run', 'ride', 'padel', 'all', 'Ride', 'swim', '', null].map(parseSportFilter))
      .toEqual(['run', 'ride', 'padel', 'all', 'all', 'all', 'all', 'all']);
  });

  it('keeps only the filters offered for the sport', () => {
    const date: EventFilters = { dateFrom: '2099-01-01' };
    const common: EventFilters = { minLength: 5, maxLength: 20, ...date };
    const pace: EventFilters = { minPace: 4, maxPace: 6 };
    const speed: EventFilters = { minSpeed: 20, maxSpeed: 30, rideType: 'road' };
    const level: EventFilters = { level: 'beginner' };
    const filters = { ...common, ...pace, ...speed, ...level };
    expect(filtersForSport(filters, 'all')).toEqual(common);
    expect(filtersForSport(filters, 'run')).toEqual({ ...common, ...pace });
    expect(filtersForSport(filters, 'ride')).toEqual({ ...common, ...speed });
    expect(filtersForSport(filters, 'padel')).toEqual({ ...date, ...level });
  });

  it('picks out the events of a sport', () => {
    const [run, ride, unknown] = (['run', 'ride', undefined] as const).map(sport => ({ ...new Event(), sport }));
    expect(eventsOfSport([run, ride, unknown], 'all')).toEqual([run, ride, unknown]);
    expect(eventsOfSport([run, ride, unknown], 'run')).toEqual([run, unknown]);
    expect(eventsOfSport([run, ride, unknown], 'ride')).toEqual([ride]);
  });

  it('leaves out events of sports that the website does not know', () => {
    const events = ['run', 'chess', 'ride', undefined, null, '', 'Run', 'constructor', 'padel'].map((sport, id) => ({ id, sport: sport as string | undefined }));
    expect(knownEvents(events).map(({ id }) => id)).toEqual([0, 2, 3, 4, 8]);
    expect(knownEvents([])).toEqual([]);
  });
});
