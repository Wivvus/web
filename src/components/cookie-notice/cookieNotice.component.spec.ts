import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CookieNoticeComponent } from './cookieNotice.component';
import { clearCookieChoice } from '../../services/cookie-choice/cookie-choice.testing';
import { readSharedCookie } from '../../utils/shared-cookie';

describe('CookieNoticeComponent', () => {
  let fixture: ComponentFixture<CookieNoticeComponent>;

  beforeEach(() => {
    clearCookieChoice();
    TestBed.configureTestingModule({ imports: [CookieNoticeComponent], providers: [provideRouter([])] });
  });

  afterEach(clearCookieChoice);

  const show = (): HTMLElement => {
    fixture = TestBed.createComponent(CookieNoticeComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  };

  it('offers both choices alike, and a link to the details', () => {
    const buttons = Array.from(show().querySelectorAll('button'));
    expect(buttons.map(button => button.textContent)).toEqual(['Accept', 'Reject optional']);
    expect(buttons[0].className).toBe(buttons[1].className);
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/cookies');
  });

  ['accepted', 'rejected'].forEach((choice, i) => {
    it(`goes away once the optional cookies are ${choice}, and stays away`, () => {
      const el = show();
      el.querySelectorAll('button')[i].click();
      fixture.detectChanges();
      expect(el.querySelector('section')).toBeNull();
      expect(JSON.parse(readSharedCookie('cookie_choice')!).choice).toBe(choice);
      expect(show().querySelector('section')).toBeNull();
    });
  });

  it('is not rendered on the server', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    expect(show().textContent).toBe('');
  });
});
