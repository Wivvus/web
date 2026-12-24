import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { Event, GpxSummary, RouteLines } from '../../../models/event.model';
import { RouteMapComponent } from '../routeMap/routeMap.component';
import { RouteFileComponent } from './routeFile.component';

describe('RouteFileComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<RouteFileComponent>;
  let component: RouteFileComponent;

  const summary: GpxSummary = { distance_km: 42.3, elevation_gain_m: 510, polyline: [] };
  // Without points no map is loaded.
  const storedRoute: RouteLines = [[]];
  const good = new File(['<gpx/>'], 'loop.gpx');
  const bad = new File(['hello'], 'bad.gpx');

  const element = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);
  const status = (): string => element('[role=status]')!.textContent!;
  const labels = (): string[] => [...fixture.nativeElement.querySelectorAll('button')].map((b: HTMLElement) => b.textContent!.trim());

  function choose(file: File): void {
    const input = element('input[type=file]') as HTMLInputElement;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new CustomEvent('change'));
    fixture.detectChanges();
  }

  function press(label: string): void {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find(b => b.textContent!.trim() === label)!.click();
    fixture.detectChanges();
  }

  const map = () => fixture.debugElement.query(By.directive(RouteMapComponent))?.componentInstance as RouteMapComponent | undefined;

  function open(stored = false): void {
    fixture = TestBed.createComponent(RouteFileComponent);
    component = fixture.componentInstance;
    component.event = new Event();
    component.ride = { avg_speed_kmh: null, all_speeds: false, ride_type: '', elevation_gain_m: null, route_url: '' };
    component.stored = stored ? storedRoute : undefined;
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['parseGpx']);
    api.parseGpx.and.callFake(file => file === bad
      ? throwError(() => ({ status: 400, error: { error: 'file is not valid GPX' } }))
      : of(summary));
    TestBed.configureTestingModule({ imports: [RouteFileComponent], providers: [{ provide: ApiService, useValue: api }] });
    open();
  });

  it('warns that the route is public before a file is chosen, and lets phones choose any file', () => {
    expect(element('#route_file_privacy')!.textContent).toContain('Everyone can see the whole route, including where it starts and ends.');
    expect(element('input[type=file]')!.hasAttribute('accept')).toBeFalse();
  });

  it('shows what the file contains and fills in empty fields', () => {
    choose(good);
    expect(api.parseGpx).toHaveBeenCalledOnceWith(good);
    expect(status()).toContain('loop.gpx: 42.3 km, 510 m elevation. It will be uploaded when you save the ride.');
    expect(status()).toContain('The distance and elevation above were filled in');
    expect([component.event.distance_km, component.ride.elevation_gain_m]).toEqual([42.3, 510]);
    expect(labels()).toEqual(['Choose another file', 'Remove file']);
  });

  it("offers the file's numbers instead of overwriting", () => {
    component.event.distance_km = 40;
    choose(good);
    expect([component.event.distance_km, component.ride.elevation_gain_m]).toEqual([40, 510]);
    expect(status()).toContain('The elevation above was filled in');
    press('Use 42.3 km from the file');
    expect(component.event.distance_km).toBe(42.3);
    expect(labels()).toEqual(['Choose another file', 'Remove file']);
  });

  it('keeps what was typed while the file was being checked', () => {
    const check = new Subject<GpxSummary>();
    api.parseGpx.and.returnValue(check);
    choose(good);
    expect(status()).toBe('Checking loop.gpx…');
    component.event.distance_km = 0;
    check.next(summary);
    expect(component.event.distance_km).toBe(0);
  });

  it('does not fill in or offer an elevation of 0', () => {
    api.parseGpx.and.returnValue(of({ ...summary, elevation_gain_m: 0 }));
    choose(good);
    expect(component.ride.elevation_gain_m).toBeNull();
    expect(status()).toContain('no elevation found');
    component.ride.elevation_gain_m = 300;
    fixture.detectChanges();
    expect(labels()).toEqual(['Choose another file', 'Remove file']);
  });

  it('keeps the earlier choice when another file is bad', () => {
    choose(good);
    choose(bad);
    expect(element('[role=alert]')!.textContent).toContain('bad.gpx was not added: file is not valid GPX. loop.gpx is still chosen.');
    expect(component.change).toBe(good);
    choose(good);
    expect(element('[role=alert]')).toBeNull();
  });

  it('keeps the saved route, or its pending removal, when a file is bad', () => {
    open(true);
    choose(bad);
    expect(component.change).toBeNull();
    expect(status()).toBe('This ride has an uploaded route.');
    press('Remove route');
    choose(bad);
    expect(component.change).toBe('remove');
  });

  it('refuses files over 5 MB without sending them', () => {
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.gpx');
    choose(file);
    expect(api.parseGpx).not.toHaveBeenCalled();
    expect(element('[role=alert]')!.textContent).toContain('GPX file must be 5 MB or smaller');
    choose(new File([new Uint8Array(5 * 1024 * 1024)], 'max.gpx'));
    expect(api.parseGpx).toHaveBeenCalledTimes(1);
  });

  it('explains other failures', () => {
    const cases: [any, RegExp][] = [
      [{ status: 0, error: {} }, /check your connection/],
      [{ status: 401, error: { error: 'x' } }, /login has expired/],
      [{ status: 413, error: '<html>' }, /5 MB or smaller/],
      [{ status: 503, error: { error: 'too many GPX files are being read' } }, /too many GPX files/],
      [{ status: 502, error: '<html>' }, /something went wrong/],
    ];
    for (const [response, message] of cases) {
      api.parseGpx.and.returnValue(throwError(() => response));
      choose(good);
      expect(element('[role=alert]')!.textContent).toMatch(message);
      expect(component.change).toBeNull();
    }
  });

  it('can cancel the check', () => {
    const check = new Subject<GpxSummary>();
    api.parseGpx.and.returnValue(check);
    choose(good);
    expect(labels()).toEqual(['Cancel']);
    press('Cancel');
    expect(check.observed).toBeFalse();
    expect(status()).toBe('No file chosen.');
    expect(document.activeElement).toBe(element('[role=status]'));
  });

  it('can undo replacing and removing the saved route', () => {
    open(true);
    choose(good);
    expect(labels()).toEqual(['Choose another file', 'Keep current route']);
    press('Keep current route');
    expect(component.change).toBeNull();
    press('Remove route');
    expect(status()).toBe('The uploaded route will be removed when you save.');
    expect(component.change).toBe('remove');
    press('Keep current route');
    expect(component.change).toBeNull();
  });

  it('draws the route that the ride will have', () => {
    open();
    expect(map()).toBeUndefined();
    open(true);
    expect(map()!.route).toBe(storedRoute);
    expect(map()!.label).toBe('Map of the uploaded route');
    choose(good);
    expect(map()!.route).toBe(summary.polyline);
    expect(map()!.label).toBe('Map of the route in loop.gpx');
    choose(bad);
    expect(map()!.route).toBe(summary.polyline);
    press('Keep current route');
    expect(map()!.route).toBe(storedRoute);
    press('Remove route');
    expect(map()).toBeUndefined();
    press('Keep current route');
    expect(map()!.route).toBe(storedRoute);
  });

  it('does not draw the saved route when it is not known what is stored', () => {
    open(true);
    fixture.componentRef.setInput('unknown', true);
    fixture.detectChanges();
    expect(map()).toBeUndefined();
    choose(good);
    expect(map()!.label).toBe('Map of the route in loop.gpx');
    press('Remove any uploaded route');
    expect(map()).toBeUndefined();
  });
});
