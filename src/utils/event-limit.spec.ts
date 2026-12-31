import { Event, SignUpOption, plainOption } from '../models/event.model';
import { attendance, isFull, isOptionFull, limitError, placesTaken } from './event-limit';

describe('event limits', () => {
  const past = '2020-07-01T09:30:00Z';
  const option = (attendee_count: number, max_attendees: number | null): SignUpOption => ({ ...plainOption(), attendee_count, max_attendees });
  const event = (options: SignUpOption[], start_time = '2099-07-01T09:30:00Z'): Event => ({
    ...new Event(), sign_up_options: options, attendee_count: options.reduce((total, { attendee_count }) => total + attendee_count, 0), start_time,
  });

  for (const [name, choice, start, full, places, short] of [
    ['no limit', option(12, null), undefined, false, '', '12 attending'],
    ['free places', option(3, 8), undefined, false, '3 of 8 places taken', '3 of 8 attending'],
    ['no free places', option(8, 8), undefined, true, '8 of 8 places taken', 'Full'],
    ['a lowered limit', option(10, 8), undefined, true, '10 people have joined, and the limit is now 8', 'Full'],
    ['a past event', option(8, 8), past, false, '8 of 8 places taken', '8 of 8 attending'],
    ['a past event with a lowered limit', option(10, 8), past, false, '10 people have joined, and the limit is now 8', '10 attending'],
  ] as const) {
    it(`describes ${name}`, () => {
      const value = event([choice], start);
      expect([isOptionFull(value, choice), isFull(value), placesTaken(choice), attendance(value)]).toEqual([full, full, places, short]);
    });
  }

  for (const [name, options, start, full, short] of [
    ['one full option and one without a limit', [option(4, 4), option(2, null)], undefined, false, '6 attending'],
    ['one full option and one with places', [option(4, 4), option(1, 3)], undefined, false, '5 of 7 attending'],
    ['one option over its limit, so that the total would hide free places', [option(5, 2), option(0, 6)], undefined, false, '5 attending'],
    ['only full options', [option(4, 4), option(5, 3)], undefined, true, 'Full'],
    ['only full options, in the past', [option(4, 4), option(3, 3)], past, false, '7 of 7 attending'],
  ] as const) {
    it(`sums up ${name}`, () => {
      const value = event([...options], start);
      expect([isFull(value), attendance(value)]).toEqual([full, short]);
    });
  }

  it('checks limits like the API', () => {
    for (const valid of [null, 2, 8, 10000]) expect(limitError(valid, 0, 1)).withContext(`${valid}`).toBeNull();
    for (const invalid of [-1, 0, 1, 2.5, 10001, NaN]) {
      expect(limitError(invalid, 0, 1)).withContext(`${invalid}`).toBe('The maximum number of people must be a whole number between 2 and 10000, or empty for no limit.');
    }
    expect(limitError(1, 0, 2)).toBe('The maximum number of people for option 1 must be a whole number between 2 and 10000, or empty for no limit, as the organiser takes the first option.');
    expect(limitError(1, 1, 2)).toBeNull();
    expect(limitError(0, 1, 2)).toBe('The maximum number of people for option 2 must be a whole number between 1 and 10000, or empty for no limit.');
  });
});
