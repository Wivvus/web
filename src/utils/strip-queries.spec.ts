import { stripQueries } from './strip-queries';

describe('stripQueries', () => {
  it('removes parameters and fragments from addresses and paths', () => {
    expect(stripQueries('https://wivvus.com/set-password?token=secret&reset=true')).toBe('https://wivvus.com/set-password');
    expect(stripQueries('/auth/google/callback?code=secret')).toBe('/auth/google/callback');
    expect(stripQueries('https://wivvus.com?token=secret')).toBe('https://wivvus.com');
    expect(stripQueries('/run/7#token=secret')).toBe('/run/7');
    expect(stripQueries('/run/7?attend=true&option=2')).toBe('/run/7');
  });

  it('finds addresses inside a longer text', () => {
    expect(stripQueries('a:href="https://wivvus.com/set-password?token=secret"nth="1"')).toBe('a:href="https://wivvus.com/set-password"nth="1"');
    expect(stripQueries('Failed at http://a.b/c?token=secret, then http://a.b/d#secret')).toBe('Failed at http://a.b/c then http://a.b/d');
    expect(stripQueries('Error: no match for /set-password?token=secret')).toBe('Error: no match for /set-password');
    expect(stripQueries('a:href="/login?token=it\'s&code=secret"nth="1"')).toBe('a:href="/login"nth="1"');
  });

  it('removes everything after a value that PostHog has masked', () => {
    expect(stripQueries('https://a.b/c?token=<masked>')).toBe('https://a.b/c');
    expect(stripQueries('https://a.b/c?code=<masked>&state=<masked>')).toBe('https://a.b/c');
    expect(stripQueries('https://a.b/c?x=1&code=<masked>&scope=email&state=<masked>&hd=a.test')).toBe('https://a.b/c');
    expect(stripQueries('/c?token=<masked>#x=secret')).toBe('/c');
    expect(stripQueries('<a href="https://a.b/c?token=<masked>&x=1">Go</a>')).toBe('<a href="https://a.b/c">Go</a>');
    expect(stripQueries('At /c?token=<masked>&x=1 and <b>/d?x=1</b>')).toBe('At /c and <b>/d?x=1</b>');
  });

  it('still ends an address at other tags', () => {
    expect(stripQueries('<p>https://a.b/c?x=1</p>')).toBe('<p>https://a.b/c</p>');
    expect(stripQueries('<p>https://a.b/c?token=<masked></p>')).toBe('<p>https://a.b/c</p>');
  });

  it('keeps everything around the addresses in autocaptured elements', () => {
    const chain = (query: string) => `a.nav:attr__href="/login${query}"href="https://a.b/login${query}"nth-child="2"text="5 < 6 > 4";div:nth-child="1"`;
    for (const query of ['?x=1&y=2#z', '?token=<masked>', '?token=<masked>&x=1&code=<masked>#z']) {
      expect(stripQueries(chain(query))).toBe(chain(''));
    }
  });

  it('leaves ordinary text and HTML as they are', () => {
    for (const text of ['5 < 6 and 7 > 4?', 'Pace <5:00/km? Yes <b>please</b> #fun', '<p class="a">Go to /login</p>', '<masked>', 'a <masked> b?c=<masked>&d']) {
      expect(stripQueries(text)).toBe(text);
    }
  });

  it('looks inside objects, their keys and lists, without changing the original', () => {
    const original = { $set_once: { $initial_current_url: 'https://a.b/c?d=e' }, list: [{ 'https://a.b/c?d=e': 1 }] };
    expect(stripQueries(original)).toEqual({ $set_once: { $initial_current_url: 'https://a.b/c' }, list: [{ 'https://a.b/c': 1 }] } as any);
    expect(original.$set_once.$initial_current_url).toBe('https://a.b/c?d=e');
  });

  it('leaves everything else as it is', () => {
    const date = new Date();
    const values = { name: 'Fancy a run? #fun', path: '/run/7', count: 3, yes: true, nothing: null, missing: undefined, date };
    expect(stripQueries(values)).toEqual(values);
    expect(stripQueries(values).date).toBe(date);
  });
});
