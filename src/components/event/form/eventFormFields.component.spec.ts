import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Event } from '../../../models/event.model';
import { EventFormFieldsComponent } from './eventFormFields.component';

describe('EventFormFieldsComponent', () => {
  let fixture: ComponentFixture<EventFormFieldsComponent>;
  let event: Event;

  async function show(startTime = '', timezone = 'Europe/London'): Promise<void> {
    TestBed.configureTestingModule({ imports: [EventFormFieldsComponent] });
    // Leaves the map as an empty element.
    TestBed.overrideComponent(EventFormFieldsComponent, {
      set: { imports: [CommonModule, FormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    event = Object.assign(new Event(), {
      name: 'Hill reps', location: { lat: 51.5, long: -0.1 }, timezone, start_time: startTime,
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
      await show('2099-06-01T09:00:00+01:00');
      expect([input('start_date').value, input('start_time').value]).toEqual(['2099-06-01', '09:00']);
      expect(fixture.componentInstance.validate()).toBeNull();
      fill(id, '');
      expect(fixture.componentInstance.validate()).toBe(required);
    });
  }

  describe('the start time of an existing event', () => {
    const fields = () => fixture.componentInstance;

    beforeEach(() => show('2099-06-01T09:00:20+01:00'));

    it('stays as it is when nothing changed', () => {
      fill('name', 'Hill sprints');
      expect(fields().validate()).toBeNull();
      expect([event.start_time, event.start_time_local]).toEqual(['2099-06-01T09:00:20+01:00', '']);
    });

    const changes: [string, () => void, () => void, string][] = [
      ['date', () => fill('start_date', '2099-06-02'), () => fill('start_date', '2099-06-01'), '2099-06-02T09:00'],
      ['time', () => fill('start_time', '10:30'), () => fill('start_time', '09:00'), '2099-06-01T10:30'],
      ['location', () => fields().onLocationPicked({ lat: 51.6, lng: -0.1 }), () => fields().onLocationPicked({ lat: 51.5, lng: -0.1 }), '2099-06-01T09:00'],
    ];
    for (const [what, change, changeBack, expected] of changes) {
      it(`is sent as local time when the ${what} changed, but not after changing it back`, () => {
        change();
        expect(fields().validate()).toBeNull();
        expect(event.start_time_local).toBe(expected);
        changeBack();
        expect(fields().validate()).toBeNull();
        expect(event.start_time_local).toBe('');
      });
    }

    it('stays as it is after clearing the time and filling it in again', () => {
      fill('start_time', '');
      expect(fields().validate()).toBe(required);
      fill('start_time', '09:00');
      expect(fields().validate()).toBeNull();
      expect(event.start_time_local).toBe('');
    });
  });

  it("shows the time that the API sent, also if the browser's timezone rules differ", async () => {
    // As if Spain had moved to another offset since the browser was released.
    await show('2099-06-01T09:30:00Z', 'Europe/Madrid');
    expect([input('start_date').value, input('start_time').value]).toEqual(['2099-06-01', '09:30']);
    fill('start_date', '2099-06-02');
    expect(event.start_time_local).toBe('2099-06-02T09:30');
  });

  it('treats a null time as cleared', async () => {
    await show('2099-06-01T09:00:00+01:00');
    fixture.componentInstance.startTime = null as any;
    fixture.componentInstance.onDateTimeChange();
    expect(event.start_time_local).toBe('');
  });

  for (const [sport, join, example] of [
    ['run', 'Join this run', '5km'], ['ride', 'Join this ride', 'Short route'], ['padel', 'Join this padel event', 'Left side'],
  ] as const) {
    it(`words the sign-up options for a ${sport} event`, async () => {
      await show();
      fixture.componentInstance.sport = sport;
      fixture.componentInstance.addOption();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(`"${join}"`);
      expect(fixture.nativeElement.querySelector('.option-input').placeholder).toContain(example);
    });
  }

  describe('the limit on the number of people', () => {
    const problem = 'The maximum number of people must be a whole number between 2 and 10,000, or empty for no limit.';

    beforeEach(() => show('2099-06-01T09:00:00+01:00'));

    it('is optional and can be removed', () => {
      expect(input('max_attendees').value).toBe('');
      expect(fixture.componentInstance.validate()).toBeNull();
      fill('max_attendees', '8');
      expect(event.max_attendees).toBe(8);
      expect(fixture.componentInstance.validate()).toBeNull();
      fill('max_attendees', '');
      expect(event.max_attendees).toBeNull();
      expect(fixture.componentInstance.validate()).toBeNull();
    });

    for (const value of ['1', '0', '-3', '2.5', '10001']) {
      it(`can't be ${value}, which stays in the field`, () => {
        fill('max_attendees', value);
        expect(fixture.componentInstance.validate()).toBe(problem);
        expect(input('max_attendees').value).toBe(value);
      });
    }

    it("isn't taken as empty when it isn't a number", () => {
      spyOnProperty(input('max_attendees'), 'validity').and.returnValue({ badInput: true } as ValidityState);
      expect(fixture.componentInstance.validate()).toBe(problem);
    });

    it('says that nobody is removed when it is lower than the number of people', () => {
      const hint = () => {
        fixture.detectChanges();
        return fixture.nativeElement.querySelector('#max_attendees_low').textContent;
      };
      event.attendee_count = 5;
      for (const value of ['', '5', '1']) {
        fill('max_attendees', value);
        expect(hint()).withContext(value).toBe('');
      }
      fill('max_attendees', '4');
      expect(hint()).toContain('5 people have already joined. Nobody will be removed');
    });
  });
});
