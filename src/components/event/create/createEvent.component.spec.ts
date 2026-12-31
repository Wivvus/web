import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { plainOption } from '../../../models/event.model';
import { CreateEventComponent } from './createEvent.component';

describe('CreateEventComponent', () => {
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['createEvent']);
    TestBed.configureTestingModule({
      imports: [CreateEventComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['createEventAbandoned']) },
        { provide: AuthService, useValue: { getUser: () => null, isAuthenticated: () => true } },
      ],
    });
  });

  function open(): ComponentFixture<CreateEventComponent> {
    const fixture = TestBed.createComponent(CreateEventComponent);
    fixture.detectChanges();
    Object.assign(fixture.componentInstance.event, {
      name: 'Hill reps', location: { lat: 51.5, long: -0.1 }, start_time_local: '2099-06-01T09:00',
    });
    return fixture;
  }

  it('keeps its creation key when trying again, also with changes', () => {
    api.createEvent.and.returnValue(throwError(() => ({ status: 0 })));
    const form = open().componentInstance;
    form.onSubmit();
    expect(form.error).toBe('Failed to create event. Please try again.');
    const [, sport, key] = api.createEvent.calls.mostRecent().args;
    expect(sport).toBe('run');
    expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);

    api.createEvent.and.returnValue(of({ event: { id: 42 } }));
    form.event.name = 'Longer hill reps';
    form.onSubmit();
    expect(api.createEvent.calls.mostRecent().args).toEqual([{ ...form.event, sign_up_options: [plainOption()] }, 'run', key]);
  });

  it('sends the limit, and keeps the form when it is refused', () => {
    api.createEvent.and.returnValue(throwError(() => ({ status: 400, error: { error: 'refused' } })));
    const form = open().componentInstance;
    form.fields.rows[0].max = '1';
    form.onSubmit();
    expect(form.error).toContain('between 2 and 10000');
    expect(api.createEvent).not.toHaveBeenCalled();
    form.fields.rows[0].max = '8';
    form.onSubmit();
    expect(api.createEvent.calls.mostRecent().args[0].sign_up_options).toEqual([{ ...plainOption(), max_attendees: 8 }]);
    expect([form.error, form.event.name, form.fields.rows[0].max]).toEqual(['refused', 'Hill reps', '8']);
  });

  it('uses a new creation key each time the form is opened', () => {
    api.createEvent.and.returnValue(of({ event: { id: 42 } }));
    const keys = [open(), open()].map(({ componentInstance }) => {
      componentInstance.onSubmit();
      return api.createEvent.calls.mostRecent().args[2];
    });
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
  });
});
