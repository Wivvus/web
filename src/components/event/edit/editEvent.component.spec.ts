import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AdminService } from '../../../services/admin/admin.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event, plainOption } from '../../../models/event.model';
import { EditEventComponent } from './editEvent.component';

describe('EditEventComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getEvent', 'updateEvent', 'updateEventAsAdmin']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventEdited']);
    TestBed.configureTestingModule({
      imports: [EditEventComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { getUser: () => ({ db_id: 1 }), isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
  });

  it('keeps the start time and options when saving a run', () => {
    const run: Event = {
      ...new Event(), id: 7, name: 'Park run', creator_id: 1, start_time: '2099-07-01T09:30:00+02:00',
      timezone: 'Europe/Madrid', location: { lat: 40.4, long: -3.7 },
      sign_up_options: [{ id: 3, text: '5km', max_attendees: 8, price_per_player: null, attendee_count: 2 }, { ...plainOption(), id: 4, text: '10km' }],
    };
    api.getEvent.and.returnValue(of(run));
    api.updateEvent.and.returnValue(of(run));
    const fixture = TestBed.createComponent(EditEventComponent);
    fixture.detectChanges();
    fixture.componentInstance.onSubmit();

    const [id, event] = api.updateEvent.calls.mostRecent().args;
    expect([id, event.start_time, event.start_time_local, event.sign_up_options]).toEqual([7, '2099-07-01T09:30:00+02:00', '', run.sign_up_options]);
    expect(metrics.eventEdited).toHaveBeenCalledWith(7, 'run');
    expect(router.navigate).toHaveBeenCalledWith(['/run', 7]);

    fixture.componentInstance.fields.startTime = '10:00';
    fixture.componentInstance.fields.onDateTimeChange();
    fixture.componentInstance.onSubmit();
    expect(api.updateEvent.calls.mostRecent().args[1].start_time_local).toBe('2099-07-01T10:00');
  });

  describe('in the admin panel', () => {
    const past: Event = {
      ...new Event(), id: 7, name: 'Park run', creator_id: 2, start_time: '2020-07-01T09:30:00+02:00',
      timezone: 'Europe/Madrid', location: { lat: 40.4, long: -3.7 },
    };
    const list = { queryParamsHandling: 'preserve' as const, replaceUrl: true };
    let logout: jasmine.Spy;

    const open = () => {
      logout = jasmine.createSpy('logout');
      TestBed.overrideProvider(AuthService, { useValue: { getUser: () => ({ db_id: 1 }), isAuthenticated: () => true, logout } });
      TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), data: { admin: true } } } });
      const fixture = TestBed.createComponent(EditEventComponent);
      fixture.detectChanges();
      return fixture.componentInstance;
    };

    it("saves someone else's past run with its date, and returns to the list", () => {
      api.getEvent.and.returnValue(of(past));
      api.updateEventAsAdmin.and.returnValue(of(past));
      const component = open();
      component.onSubmit();
      const [id, event, sport] = api.updateEventAsAdmin.calls.mostRecent().args;
      expect([id, event.start_time, event.start_time_local, event.sign_up_options, sport]).toEqual([7, '2020-07-01T09:30:00+02:00', '', [plainOption()], 'run']);
      expect(api.updateEvent).not.toHaveBeenCalled();
      expect(metrics.eventEdited).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });

      component.fields.onLocationPicked({ lat: 40.5, lng: -3.7 });
      component.onSubmit();
      expect(api.updateEventAsAdmin.calls.mostRecent().args[1].start_time_local).toBe('2020-07-01T09:30');
    });

    it('returns to the list without saving', () => {
      api.getEvent.and.returnValue(of(past));
      open().goBack();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { eventId: 7 } });
    });

    for (const [status, message] of [[404, "We couldn't find that run."], [500, "Sorry, we couldn't load that run. Please try again."]] as const) {
      it(`returns to the list if loading fails with ${status}`, () => {
        api.getEvent.and.returnValue(throwError(() => ({ status, error: {} })));
        open();
        expect(router.navigate).toHaveBeenCalledOnceWith(['/admin'], { ...list, state: { message } });
      });
    }

    it('changes the options', () => {
      api.getEvent.and.returnValue(of({ ...past, sign_up_options: [{ ...plainOption(), id: 3, text: '5km' }] }));
      api.updateEventAsAdmin.and.returnValue(of(past));
      const component = open();
      Object.assign(component.fields.rows[0], { text: 'Short', max: '12' });
      component.onSubmit();
      expect(api.updateEventAsAdmin.calls.mostRecent().args[1].sign_up_options).toEqual([{ ...plainOption(), id: 3, text: 'Short', max_attendees: 12 }]);
    });

    it('says why saving failed', () => {
      api.getEvent.and.returnValue(of(past));
      const component = open();
      const ended = jasmine.createSpy('ended');
      TestBed.inject(AdminService).accessEnded.subscribe(ended);
      const fail = (status: number, error: object = {}) => {
        api.updateEventAsAdmin.and.returnValue(throwError(() => ({ status, error })));
        component.onSubmit();
      };
      fail(400, { error: 'start time must be in the future' });
      expect(component.error).toBe('start time must be in the future');
      fail(404);
      expect(component.error).toBe('Failed to save changes. Please try again.');
      expect(ended).not.toHaveBeenCalled();
      fail(403);
      expect(ended).toHaveBeenCalledTimes(1);
      Object.assign(router, { url: '/admin/run/7/edit?q=a%26b' });
      fail(401);
      const url = new URL(logout.calls.mostRecent().args[0], 'http://localhost');
      expect(url.searchParams.get('returnUrl')).toBe('/admin/run/7/edit?q=a%26b');
      expect(url.searchParams.get('message')).toContain('your changes were not saved');
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  for (const [sport, target] of [['ride', ['/ride', 7, 'edit']], ['padel', ['/padel', 7, 'edit']]] as const) {
    it(`sends a ${sport} event to its own edit page`, () => {
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport } })));
      TestBed.createComponent(EditEventComponent).detectChanges();
      expect(router.navigate).toHaveBeenCalledOnceWith([...target], { replaceUrl: true });
    });
  }

  it('goes home for an event that is gone, or of a sport that the website does not know', () => {
    for (const error of [{ error: 'event not found' }, { error: 'event not found', sport: 'chess' }]) {
      router.navigate.calls.reset();
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error })));
      TestBed.createComponent(EditEventComponent).detectChanges();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
    }
  });
});
