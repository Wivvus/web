import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  const allowed = [
    '/', '/run/7', '/run/7?attend=true', '/ride/7?ref=x&attend=true#attendees', '/ride/create', '/account',
    '/?sport=ride', '/run/7?next=https://evil.example', '/run/7?name=a%20b%5Cc', '/loginx', '/run/login',
  ];
  for (const url of allowed) {
    it(`allows ${url}`, () => expect(safeReturnUrl(url)).toBe(url));
  }

  const refused = [
    null, undefined, '', 'run/7', '?x', '#x', '.', '..//evil.example',
    '//evil.example', '///evil.example', '/\\evil.example', '\\\\evil.example', '\\/evil.example', '/run\\7',
    '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '\t//evil.example', ' //evil.example', ' /run/7', '/\u0000/evil.example', '/\u00a0/x',
    'https://evil.example', 'https:evil.example', 'https:/evil.example', 'http://evil.example/run/7', 'ftp://evil.example',
    'javascript:alert(1)', 'JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'blob:https://evil.example/x', 'evil.example',
    '/login', '/login?returnUrl=/login', '/login/', '/login;x=1', '/%6Cogin', '/login#x', '/register', '/set-password?token=x', '/auth/google/callback?code=x',
    '/run/%E0%A4%A',
  ];
  for (const url of refused) {
    it(`goes home instead of to ${JSON.stringify(url)}`, () => expect(safeReturnUrl(url)).toBe('/'));
  }
});
