import { Event } from '../models/event.model';
import { attendance, isFull, limitError, placesTaken } from './event-limit';

describe('event limits', () => {
  const event = (attendee_count: number, max_attendees?: number | null, start_time = '2099-07-01T09:30:00Z'): Event =>
    ({ ...new Event(), attendee_count, max_attendees, start_time });
  const past = '2020-07-01T09:30:00Z';

  for (const [name, value, full, places, short] of [
    ['no limit', event(12, null), false, '', '12 attending'],
    ['an older API', event(12), false, '', '12 attending'],
    ['free places', event(3, 8), false, '3 of 8 places taken', '3 of 8 attending'],
    ['no free places', event(8, 8), true, '8 of 8 places taken', 'Full'],
    ['a lowered limit', event(10, 8), true, '10 people have joined, and the limit is now 8', 'Full'],
    ['a past event', event(8, 8, past), false, '8 of 8 places taken', '8 of 8 attending'],
    ['a past event with a lowered limit', event(10, 8, past), false, '10 people have joined, and the limit is now 8', '10 attending'],
  ] as const) {
    it(`describes ${name}`, () => {
      expect([isFull(value), placesTaken(value), attendance(value)]).toEqual([full, places, short]);
    });
  }

  it('checks limits like the API', () => {
    for (const valid of [undefined, null, 2, 8, 10000]) expect(limitError(valid)).withContext(`${valid}`).toBeNull();
    for (const invalid of [-1, 0, 1, 2.5, 10001, NaN]) expect(limitError(invalid)).withContext(`${invalid}`).toContain('between 2 and 10,000');
  });
});
