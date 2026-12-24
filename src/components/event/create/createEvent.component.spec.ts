import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CreateEventComponent } from './createEvent.component';
import { MetricsService } from '../../../services/metrics/metrics.service';

describe('CreateEventComponent', () => {
  let fixture: ComponentFixture<CreateEventComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [CreateEventComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['eventCreated', 'createEventAbandoned']) },
      ],
    });
    // Leaves the map and header as empty elements.
    TestBed.overrideComponent(CreateEventComponent, {
      set: { imports: [CommonModule, FormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    fixture = TestBed.createComponent(CreateEventComponent);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    fixture.componentInstance.event.name = 'Hill reps';
    fixture.componentInstance.onLocationPicked({ lat: 51.5, lng: -0.1 });
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const fill = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new window.Event('input'));
  };

  const submit = () => {
    el.querySelector<HTMLButtonElement>('.btn-submit')!.click();
    fixture.detectChanges();
  };

  const error = () => el.querySelector('.form-error')?.textContent;

  it('asks for the start time again after it is cleared', () => {
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    fill('start_time', '');
    fill('start_date', '2099-06-02');
    submit();
    expect(error()).toBe('Start date and time are required.');
    http.expectNone(() => true);

    fill('start_time', '10:30');
    submit();
    expect(error()).toBeUndefined();
    const { body } = http.expectOne({ method: 'POST' }).request;
    expect(body.start_time_local).toBe('2099-06-02T10:30');
  });

  it('asks for the start date again after it is cleared', () => {
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    fill('start_date', '');
    submit();
    expect(error()).toBe('Start date and time are required.');
  });

  it('treats a null time as cleared', () => {
    const component = fixture.componentInstance;
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    component.startTime = null as any;
    component.onDateTimeChange();
    expect(component.event.start_time_local).toBe('');
  });

  it("sends the new run's ID with the event_created metric", () => {
    const metrics = TestBed.inject(MetricsService) as jasmine.SpyObj<MetricsService>;
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    submit();
    http.expectOne({ method: 'POST' }).flush({
      success: true,
      message: 'event received succesfully',
      event: { id: 42, name: 'Hill reps' },
    });
    expect(metrics.eventCreated).toHaveBeenCalledOnceWith(42);
  });

  it('keeps its creation key when trying again, also with changes', () => {
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    submit();
    const first = http.expectOne({ method: 'POST' });
    const key = first.request.body.creation_key;
    expect(key).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    first.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(error()).toBe('Failed to create event. Please try again.');

    fill('name', 'Longer hill reps');
    submit();
    const { body } = http.expectOne({ method: 'POST' }).request;
    expect(body.name).toBe('Longer hill reps');
    expect(body.creation_key).toBe(key);
  });

  it('uses a new creation key each time the form is opened', () => {
    const keyOf = (form: CreateEventComponent) => {
      form.event.name = 'Hill reps';
      form.onLocationPicked({ lat: 51.5, lng: -0.1 });
      form.event.start_time_local = '2099-06-01T09:00';
      form.onSubmit();
      return http.expectOne({ method: 'POST' }).request.body.creation_key;
    };
    const key = keyOf(fixture.componentInstance);
    expect(key).toBeTruthy();
    expect(keyOf(TestBed.createComponent(CreateEventComponent).componentInstance)).not.toBe(key);
  });
});
