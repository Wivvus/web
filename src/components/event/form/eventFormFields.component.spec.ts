import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Event } from '../../../models/event.model';
import { EventFormFieldsComponent } from './eventFormFields.component';

describe('EventFormFieldsComponent', () => {
  let fixture: ComponentFixture<EventFormFieldsComponent>;
  let event: Event;

  async function show(startTime = ''): Promise<void> {
    TestBed.configureTestingModule({ imports: [EventFormFieldsComponent] });
    // Leaves the map as an empty element.
    TestBed.overrideComponent(EventFormFieldsComponent, {
      set: { imports: [CommonModule, FormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    event = Object.assign(new Event(), {
      name: 'Hill reps', location: { lat: 51.5, long: -0.1 }, timezone: 'Europe/London', start_time: startTime,
    });
    fixture = TestBed.createComponent(EventFormFieldsComponent);
    fixture.componentInstance.event = event;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function input(id: string): HTMLInputElement {
    return fixture.nativeElement.querySelector(`#${id}`);
  }

  function fill(id: string, value: string): void {
    input(id).value = value;
    input(id).dispatchEvent(new window.Event('input'));
  }

  const required = 'Start date and time are required.';

  it('asks for the start time again after it is cleared on a new event', async () => {
    await show();
    fill('start_date', '2099-06-01');
    fill('start_time', '09:00');
    expect(fixture.componentInstance.validate()).toBeNull();

    fill('start_time', '');
    fill('start_date', '2099-06-02');
    expect(fixture.componentInstance.validate()).toBe(required);

    fill('start_time', '10:30');
    expect(fixture.componentInstance.validate()).toBeNull();
    expect(event.start_time_local).toBe('2099-06-02T10:30');
  });

  for (const id of ['start_date', 'start_time']) {
    it(`asks again after ${id} is cleared on an existing event`, async () => {
      await show('2099-06-01T08:00:00Z');
      expect([input('start_date').value, input('start_time').value]).toEqual(['2099-06-01', '09:00']);
      expect(fixture.componentInstance.validate()).toBeNull();
      fill(id, '');
      expect(fixture.componentInstance.validate()).toBe(required);
    });
  }

  it('treats a null time as cleared', async () => {
    await show('2099-06-01T08:00:00Z');
    fixture.componentInstance.startTime = null as any;
    fixture.componentInstance.onDateTimeChange();
    expect(event.start_time_local).toBe('');
  });
});
