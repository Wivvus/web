import { ComponentFixture, TestBed } from '@angular/core/testing';
import { parseRouteLink } from '../../../utils/route-link';
import { RouteLinkComponent } from './routeLink.component';

describe('RouteLinkComponent', () => {
  let fixture: ComponentFixture<RouteLinkComponent>;
  const el = <T extends HTMLElement>(selector: string): T | null => fixture.nativeElement.querySelector(selector);

  function open(url: string, embedUrl?: string): void {
    fixture = TestBed.createComponent(RouteLinkComponent);
    const link = parseRouteLink(url)!;
    // Nothing is loaded from the real sites in tests.
    if (link.embed) link.embed.url = embedUrl ?? 'about:blank';
    fixture.componentRef.setInput('link', link);
    fixture.detectChanges();
  }
  const press = (): void => {
    el<HTMLButtonElement>('.btn-embed')!.focus();
    el<HTMLButtonElement>('.btn-embed')!.click();
    fixture.detectChanges();
  };

  it('loads the map only when asked, and always shows the link', () => {
    open('https://www.strava.com/routes/1', 'about:blank#embed');
    expect(el('iframe')).toBeNull();
    expect(el('.btn-embed')!.textContent).toBe('Show map from Strava');
    expect(el('[role=status]')!.textContent).toContain('This loads content from Strava, which may set cookies.');

    press();
    const iframe = el<HTMLIFrameElement>('iframe')!;
    expect(iframe.src).toBe('about:blank#embed');
    expect(iframe.title).toBe('Route map from Strava');
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(iframe.getAttribute('loading')).toBe('lazy');
    expect(el('[role=status]')!.textContent).toContain('the route may be private or no longer exist');
    expect(el<HTMLAnchorElement>('.route-link')!.href).toBe('https://www.strava.com/routes/1');

    expect(document.activeElement).toBe(el('.btn-embed'));
    expect(el('.btn-embed')!.textContent).toBe('Hide map from Strava');
    press();
    expect(el('iframe')).toBeNull();
    expect(el('.route-link')).not.toBeNull();
  });

  it('only links to other sites', () => {
    open('https://evil.example/www.strava.com/routes/1');
    const link = el<HTMLAnchorElement>('.route-link')!;
    expect(link.textContent).toBe('Open the route on evil.example');
    expect([link.target, link.rel]).toEqual(['_blank', 'noopener noreferrer nofollow']);
    expect(el('.btn-embed')).toBeNull();
  });
});
