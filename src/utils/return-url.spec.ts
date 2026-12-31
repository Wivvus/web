import { safeReturnUrl } from './return-url';
import { useSites } from './sites.testing';

describe('safeReturnUrl', () => {
  useSites();

  const allowed = [
    '/', '/run/7', '/run/7?attend=true', '/run/7?attend=true&option=2', '/ride/7?ref=x&attend=true#attendees', '/ride/create', '/account',
    '/?sport=ride', '/run/7?next=https://evil.example', '/run/7?name=a%20b%5Cc', '/loginx', '/run/login',
    'https://wivvus.com/', 'https://wivvus.com/run/7', 'https://run.wivvus.com/7?attend=true&option=2', 'https://cycle.wivvus.com/ride/7?x=1#top',
    'https://padel.wivvus.com/7?attend=true',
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
    'https://run.wivvus.com', 'https://run.wivvus.com?x', 'http://run.wivvus.com/7', 'HTTPS://RUN.WIVVUS.COM/7', '//run.wivvus.com/7',
    'https://wivvus.com:443/', 'https://run.wivvus.com:8443/7', 'https://wivvus.com:pass@evil.example/', 'https://wivvus.com@evil.example/',
    'https://user@run.wivvus.com/7', 'https://user:pass@run.wivvus.com/7', 'https://run.wivvus.com.evil.example/7', 'https://run.wivvus.community/7',
    'https://evilrun.wivvus.com/7', 'https://api.wivvus.com/', 'https://www.wivvus.com/', 'https://run.wivvus.com./7', 'https://run.wivvus.com%2eevil.example/',
    'https://evil.example/https://run.wivvus.com/7', 'https://evil.example#https://run.wivvus.com/7', 'https:///run.wivvus.com/7',
    'https://run.wivvus.com//evil.example', 'https://run.wivvus.com/\\evil.example', 'https://run.wivvus.com\\@evil.example/',
    'javascript:https://run.wivvus.com/', ' https://run.wivvus.com/7', 'https://run.wivvus.com/\t/evil.example', 'https://rún.wivvus.com/7',
    'https://run.wivvus.com/login?returnUrl=https://run.wivvus.com/login', 'https://wivvus.com/login', 'https://cycle.wivvus.com/auth/google/callback?code=x',
  ];
  for (const url of refused) {
    it(`goes home instead of to ${JSON.stringify(url)}`, () => expect(safeReturnUrl(url)).toBe('/'));
  }
});
