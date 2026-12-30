import { levelError } from './padel-level';

describe('levelError', () => {
  it('accepts every level from 1.0 to 7.0, and an empty text', () => {
    for (let tenths = 10; tenths <= 70; tenths++) expect(levelError('Your level', (tenths / 10).toFixed(1))).withContext(`${tenths}`).toBeNull();
    for (const text of ['3,4', ' 7 ', '']) expect(levelError('Your level', text)).withContext(text).toBeNull();
  });

  it('says what is wrong with others', () => {
    for (const text of ['0.9', '7,1', '0', '-3', '35', 'abc']) expect(levelError('Your level', text)).withContext(text).toBe('Your level must be a number from 1.0 to 7.0.');
    for (const text of ['3.45', '3,45', '3.50']) expect(levelError('Your level', text)).withContext(text).toBe('Your level can only have one decimal, such as 3.5.');
  });
});
