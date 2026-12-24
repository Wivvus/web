import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { EditEventComponent } from './editEvent.component';
import { HeaderComponent } from '../../header/header.component';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event } from '../../../models/event.model';

describe('EditEventComponent', () => {
  let fixture: ComponentFixture<EditEventComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [EditEventComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: AuthService, useValue: { getUser: () => ({ db_id: 3 }), isAuthenticated: () => true } },
        { provide: MetricsService, useValue: jasmine.createSpyObj('MetricsService', ['eventEdited']) },
      ],
    });
    // Leaves the map as an empty element.
    TestBed.overrideComponent(EditEventComponent, {
      set: { imports: [CommonModule, FormsModule, HeaderComponent], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    fixture = TestBed.createComponent(EditEventComponent);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne({ method: 'GET' }).flush(Object.assign(new Event(), {
      id: 7,
      name: 'Hill reps',
      creator_id: 3,
      start_time: '2099-06-01T08:00:00Z',
      timezone: 'Europe/London',
      location: { lat: 51.5, long: -0.1 },
    }));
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
    expect(el.querySelector<HTMLInputElement>('#start_time')!.value).toBe('09:00');
    fill('start_time', '');
    fill('start_date', '2099-06-02');
    submit();
    expect(error()).toBe('Start date and time are required.');
    http.expectNone(() => true);

    fill('start_time', '10:30');
    submit();
    expect(error()).toBeUndefined();
    const { body } = http.expectOne({ method: 'PUT' }).request;
    expect(body.start_time_local).toBe('2099-06-02T10:30');
    expect('start_time' in body).toBeFalse();
    expect('creation_key' in body).toBeFalse();
  });

  it('asks for the start date again after it is cleared', () => {
    fill('start_date', '');
    submit();
    expect(error()).toBe('Start date and time are required.');
  });

  it('treats a null time as cleared', () => {
    const component = fixture.componentInstance;
    component.startTime = null as any;
    component.onDateTimeChange();
    expect(component.event!.start_time_local).toBe('');
  });
});
