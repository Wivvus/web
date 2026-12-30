import { decimalText, hasMoreDecimals, parseDecimal } from './decimal';

describe('parseDecimal', () => {
  it('takes a comma or a point', () => {
    for (const [text, value] of [['6.50', 6.5], ['6,50', 6.5], [' 6,5 ', 6.5], ['6', 6], ['6,', 6], ['0', 0], ['1000', 1000]] as const) {
      expect(parseDecimal(text, 2)).withContext(text).toBe(value);
    }
    expect(parseDecimal('3,4', 1)).toBe(3.4);
  });

  it('gives null only if there is no text', () => {
    expect([parseDecimal('', 2), parseDecimal('  ', 2)]).toEqual([null, null]);
  });

  it('refuses everything else', () => {
    for (const text of ['1,000', '1.000', '6,50 €', '1e1', '-3', '+3', '1,000.50', '1 000', '.5', ',', '0x1', 'Infinity', 'six', '٣']) {
      expect(parseDecimal(text, 2)).withContext(text).toBeNaN();
    }
    expect(parseDecimal('3,45', 1)).toBeNaN();
  });
});

describe('hasMoreDecimals', () => {
  it('counts the decimals in the text, also zeros', () => {
    expect(['1,000', ' 6.505 '].map(text => hasMoreDecimals(text, 2))).toEqual([true, true]);
    expect(['6.50', '1000', '6.505 €', ''].map(text => hasMoreDecimals(text, 2))).toEqual([false, false, false, false]);
  });
});

describe('decimalText', () => {
  it("has fixed decimals in the reader's format, which can be read back", () => {
    expect([decimalText(6.5, 2, 'en-GB'), decimalText(6.5, 2, 'es'), decimalText(4, 1, 'en-GB'), decimalText(null, 2)]).toEqual(['6.50', '6,50', '4.0', '']);
    for (const locale of ['en', 'es', 'de-CH', 'fr', 'sv', 'pl', 'ar-MA', 'ar-EG', 'fa', 'hi']) {
      expect(parseDecimal(decimalText(1000, 2, locale), 2)).withContext(locale).toBe(1000);
      expect(parseDecimal(decimalText(3.4, 1, locale), 1)).withContext(locale).toBe(3.4);
    }
  });
});
