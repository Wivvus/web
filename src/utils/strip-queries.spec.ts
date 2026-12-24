import { stripQueries } from './strip-queries';

describe('stripQueries', () => {
  it('removes parameters and fragments from addresses and paths', () => {
    expect(stripQueries('https://wivvus.com/set-password?token=secret&reset=true')).toBe('https://wivvus.com/set-password');
    expect(stripQueries('/auth/google/callback?code=secret')).toBe('/auth/google/callback');
    expect(stripQueries('https://wivvus.com?token=secret')).toBe('https://wivvus.com');
    expect(stripQueries('/run/7#token=secret')).toBe('/run/7');
  });

  it('finds addresses inside a longer text', () => {
    expect(stripQueries('a:href="https://wivvus.com/set-password?token=secret"nth="1"')).toBe('a:href="https://wivvus.com/set-password"nth="1"');
    expect(stripQueries('Failed at http://a.b/c?token=secret, then http://a.b/d#secret')).toBe('Failed at http://a.b/c then http://a.b/d');
    expect(stripQueries('Error: no match for /set-password?token=secret')).toBe('Error: no match for /set-password');
    expect(stripQueries('a:href="/login?token=it\'s&code=secret"nth="1"')).toBe('a:href="/login"nth="1"');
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
