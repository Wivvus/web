import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CookiesComponent } from './cookies.component';
import { AuthService } from '../../services/authentication/auth.service';
import { SeoService } from '../../services/seo/seo.service';
import { clearCookieChoice } from '../../services/cookie-choice/cookie-choice.testing';

describe('CookiesComponent', () => {
  beforeEach(clearCookieChoice);
  afterEach(clearCookieChoice);

  it('shows the current choice and changes it', () => {
    const seo = jasmine.createSpyObj('SeoService', ['setPage']);
    TestBed.configureTestingModule({
      imports: [CookiesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        { provide: SeoService, useValue: seo },
      ],
    });
    const fixture = TestBed.createComponent(CookiesComponent);
    fixture.detectChanges();
    const state = () => fixture.nativeElement.querySelector('[role="status"]').textContent.trim();
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.choice button'));
    const pressed = () => buttons.map(button => button.getAttribute('aria-pressed'));

    expect(seo.setPage).toHaveBeenCalledOnceWith('Cookies', jasmine.any(String), '/cookies');
    expect(state()).toBe("You haven't chosen yet, so statistics are off.");
    expect(pressed()).toEqual(['false', 'false']);
    buttons[0].click();
    fixture.detectChanges();
    expect(state()).toContain('Statistics are on.');
    expect(pressed()).toEqual(['true', 'false']);
    buttons[1].click();
    fixture.detectChanges();
    expect(state()).toContain('Statistics are off.');
    expect(pressed()).toEqual(['false', 'true']);
  });

  it('has its own title and canonical address', () => {
    const doc = document.implementation.createHTMLDocument();
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc }] });
    TestBed.inject(SeoService).setPage('Cookies', 'What we store', '/cookies');
    expect(doc.title).toBe('Cookies | Wivvus');
    expect(doc.querySelector('link[rel="canonical"]')!.getAttribute('href')).toMatch(/\/cookies$/);
    expect(doc.querySelector('meta[name="description"]')!.getAttribute('content')).toBe('What we store');
  });
});
