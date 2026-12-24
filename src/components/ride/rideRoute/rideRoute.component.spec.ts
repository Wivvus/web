import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, RouteLines } from '../../../models/event.model';
import { parseRouteLink } from '../../../utils/route-link';
import { RideRouteComponent } from './rideRoute.component';

describe('RideRouteComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: jasmine.SpyObj<AuthService>;
  let confirmation: jasmine.Spy;
  let fixture: ComponentFixture<RideRouteComponent>;

  const past = '2020-07-01T09:30:00+02:00';
  const future = '2099-07-01T09:30:00+02:00';
  const el = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);
  const alert = () => el('[role=alert]')?.textContent;
  const button = () => el('.btn-remove-route');
  const press = (): void => {
    button()!.focus();
    button()!.click();
    fixture.detectChanges();
  };

  // Without points no map is loaded.
  function open(start_time = past, userId: number | null = 1, route_polyline: RouteLines | undefined = [], url = ''): void {
    auth.getUser.and.returnValue(userId === null ? null : { db_id: userId } as any);
    fixture = TestBed.createComponent(RideRouteComponent);
    fixture.componentRef.setInput('event', {
      ...new Event(7, 'Sunday loop'), sport: 'ride', creator_id: 1, start_time,
      ride: { avg_speed_kmh: 25, all_speeds: false, ride_type: 'road', elevation_gain_m: 0, route_url: url, route_polyline },
    });
    fixture.componentRef.setInput('link', parseRouteLink(url));
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['deleteGpx']);
    auth = jasmine.createSpyObj('AuthService', ['getUser', 'logout']);
    confirmation = spyOn(window, 'confirm').and.returnValue(true);
    TestBed.configureTestingModule({
      imports: [RideRouteComponent],
      providers: [{ provide: ApiService, useValue: api }, { provide: AuthService, useValue: auth }],
    });
  });

  it('shows the uploaded route, the link or both', () => {
    const link = 'https://www.strava.com/routes/1';
    open(future, null, [], link);
    expect([!!el('route-map'), !!el('route-link')]).toEqual([true, true]);
    open(future, null, []);
    expect([!!el('route-map'), !!el('route-link')]).toEqual([true, false]);
    fixture = TestBed.createComponent(RideRouteComponent);
    fixture.componentRef.setInput('event', { ...new Event(7), ride: { route_url: link } });
    fixture.componentRef.setInput('link', parseRouteLink(link));
    fixture.detectChanges();
    expect([!!el('route-map'), !!el('route-link')]).toEqual([false, true]);
  });

  it('only lets the creator of a past ride remove the route', () => {
    open(past, 1);
    expect(button()!.textContent).toBe('Remove route');
    for (const [start, user] of [[past, 2], [past, null], [future, 1]] as const) {
      open(start, user);
      expect(button()).withContext(`${start} ${user}`).toBeNull();
    }
  });

  it('removes the route after a confirmation', () => {
    open(past, 1, [], 'https://www.strava.com/routes/1');
    confirmation.and.returnValue(false);
    press();
    expect(api.deleteGpx).not.toHaveBeenCalled();

    confirmation.and.returnValue(true);
    const response = new Subject<unknown>();
    api.deleteGpx.and.returnValue(response);
    press();
    expect(button()!.textContent).toBe('Removing…');
    expect(button()!.getAttribute('aria-disabled')).toBe('true');
    press();
    expect(api.deleteGpx).toHaveBeenCalledOnceWith(7);

    response.next({ success: true });
    fixture.detectChanges();
    expect(el('route-map')).toBeNull();
    expect(button()).toBeNull();
    expect(el('.remove-status')!.textContent).toBe('The uploaded route was removed.');
    expect(document.activeElement).toBe(el('.remove-status'));
    expect(el('route-link')).not.toBeNull();
  });

  for (const [name, error, message] of [
    ['a refusal', { status: 403, error: { error: 'not the event creator' } }, 'The route was not removed: not the event creator.'],
    ['a lost reply', { status: 0, error: {} }, 'The route may still be public: please check your connection and try again.'],
    ['a server error', { status: 500, error: { error: 'failed to save GPX file' } }, 'The route may still be public: failed to save GPX file.'],
    ['a gateway error', { status: 504, error: '<html>' }, 'The route may still be public: something went wrong, please try again.'],
    ['a deleted ride', { status: 404, error: { error: 'event not found' } }, 'This ride no longer exists.'],
  ] as const) {
    it(`is honest about ${name} and offers to try again`, () => {
      api.deleteGpx.and.returnValue(throwError(() => error));
      open();
      press();
      expect(alert()).toBe(message);
      expect(el('route-map')).not.toBeNull();
      expect(button()!.textContent).toBe('Try again');
      expect(document.activeElement).toBe(button());

      api.deleteGpx.and.returnValue(of({ success: true }));
      press();
      expect(confirmation).toHaveBeenCalledTimes(1);
      expect(alert()).toBeUndefined();
      expect(el('.remove-status')!.textContent).toBe('The uploaded route was removed.');
    });
  }

  it('still does not know after a lost reply and then an expired login', () => {
    open();
    api.deleteGpx.and.returnValue(throwError(() => ({ status: 401, error: { error: 'x' } })));
    press();
    expect(alert()).toBe('The route was not removed: your login has expired, please log in again.');
    api.deleteGpx.and.returnValue(throwError(() => ({ status: 0, error: {} })));
    press();
    api.deleteGpx.and.returnValue(throwError(() => ({ status: 401, error: { error: 'x' } })));
    press();
    expect(alert()).toBe('The route may still be public: your login has expired, please log in again.');
    fixture.nativeElement.querySelectorAll('.btn-remove-route')[1].click();
    expect(auth.logout.calls.mostRecent().args[0]).toMatch(/^\/login\?returnUrl=%2Fride%2F7&message=/);
  });
});
