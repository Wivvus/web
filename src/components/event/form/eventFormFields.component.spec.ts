import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Event, SignUpOption, Sport, plainOption } from '../../../models/event.model';
import { EventFormFieldsComponent } from './eventFormFields.component';

describe('EventFormFieldsComponent', () => {
  let fixture: ComponentFixture<EventFormFieldsComponent>;
  let event: Event;

  async function show(startTime = '', timezone = 'Europe/London', changes: Partial<Event> = {}, sport: Sport = 'run'): Promise<void> {
    TestBed.configureTestingModule({ imports: [EventFormFieldsComponent] });
    // Leaves the map as an empty element.
    TestBed.overrideComponent(EventFormFieldsComponent, {
      set: { imports: [CommonModule, FormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    event = Object.assign(new Event(), {
      name: 'Hill reps', location: { lat: 51.5, long: -0.1 }, timezone, start_time: startTime, ...changes,
    });
    fixture = TestBed.createComponent(EventFormFieldsComponent);
    fixture.componentInstance.event = event;
    fixture.componentInstance.sport = sport;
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

  describe('the sign-up options', () => {
    const el = (): HTMLElement => fixture.nativeElement;
    const all = <T extends HTMLElement = HTMLInputElement>(selector: string) => Array.from(el().querySelectorAll<T>(selector));
    const fields = () => fixture.componentInstance;
    const texts = () => all('.option-text').map(field => field.value);
    const option = (changes: Partial<SignUpOption>): SignUpOption => ({ ...plainOption(), ...changes });
    const short = option({ id: 11, text: 'Short', max_attendees: 8, attendee_count: 5 });
    const long = option({ id: 12, text: 'Long', attendee_count: 3 });
    const extra = option({ id: 13, text: 'Extra', max_attendees: 1, attendee_count: 1 });
    const visible = () => el().querySelector('.options')!.textContent!.replace(/\s+/g, ' ');

    /** As someone does, with the values of new fields in place. */
    async function click(selector: string, index = 0): Promise<void> {
      all(selector)[index].click();
      await fixture.whenStable();
      fixture.detectChanges();
    }
    function typeIn(selector: string, value: string, index = 0): void {
      const field = all(selector)[index];
      field.value = value;
      field.dispatchEvent(new window.Event('input'));
      fixture.detectChanges();
    }
    const edit = (options: SignUpOption[], sport: Sport = 'run') =>
      show('2099-06-01T09:00:00+01:00', undefined, { id: 7, sign_up_options: options }, sport);

    beforeEach(() => document.body.focus());

    for (const [sport, join, example] of [
      ['run', 'Join this run', '5km'], ['ride', 'Join this ride', 'Short route'], ['padel', 'Join this padel event', 'Left side'],
    ] as const) {
      it(`start with one for a ${sport}, which needs no answer`, async () => {
        await show('2099-06-01T09:00:00+01:00', undefined, {}, sport);
        expect(all('.option').length).toBe(1);
        expect(all('.option-text')[0].placeholder).toBe(join);
        expect(all('.btn-remove-option').length).toBe(0);
        expect(all('.option-price').length).toBe(sport === 'padel' ? 1 : 0);
        expect(fields().validate()).toBeNull();
        expect(fields().options).toEqual([plainOption()]);
        await click('.btn-add-option');
        expect(texts()).toEqual([join, '']);
        expect(all('.option-text')[1].placeholder).toContain(example);
        await click('.btn-remove-option', 1);
        expect(fields().options).toEqual([plainOption()]);
      });
    }

    it('are sent in order, with the ID, text, limit and price of each', async () => {
      await edit([short, long], 'padel');
      typeIn('.option-text', '  Shorter ');
      typeIn('.option-max', '4');
      typeIn('.option-price', '4,50');
      await click('.btn-add-option');
      typeIn('.option-text', 'Just to watch', 2);
      typeIn('.option-price', ' 6 ', 2);
      expect(fields().validate()).toBeNull();
      expect(fields().options).toEqual([
        { ...short, text: 'Shorter', max_attendees: 4, price_per_player: 4.5 }, long, option({ text: 'Just to watch', price_per_player: 6 }),
      ]);
    });

    it('keep their own values and ID when another one is removed, also after adding one', async () => {
      await edit([short, long, extra]);
      await click('.btn-remove-option', 1);
      expect(texts()).toEqual(['Short', 'Extra']);
      expect(all('.option-max').map(field => field.value)).toEqual(['8', '1']);
      await click('.btn-add-option');
      typeIn('.option-text', 'New', 2);
      typeIn('.option-text', 'Extras', 1);
      expect(fields().options.map(({ id, text, max_attendees }) => [id, text, max_attendees])).toEqual([[11, 'Short', 8], [13, 'Extras', 1], [null, 'New', null]]);
      await click('.btn-remove-option', 0);
      expect(fields().options.map(({ id, text }) => [id, text])).toEqual([[13, 'Extras'], [null, 'New']]);
      const ids = all('.options [id]').map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('are followed by the button to add one, then the prices\' hint', async () => {
      await edit([short, long], 'padel');
      const order = all('#options_title, #max_hint, .options-list, .btn-add-option, #price_hint').map(part => part.id || part.className);
      expect(order).toEqual(['options_title', 'max_hint', 'options-list', 'btn-add-option', 'price_hint']);
    });

    it('have to keep one', async () => {
      await edit([short, long]);
      await click('.btn-remove-option', 0);
      expect(all('.btn-remove-option').length).toBe(0);
      expect(fields().options).toEqual([long]);
    });

    it('keep the focus somewhere useful when adding and removing', async () => {
      await edit([short, long]);
      await click('.btn-add-option');
      expect(document.activeElement).toBe(all('.option-text')[2]);
      await click('.btn-remove-option', 1);
      expect(document.activeElement).toBe(all('.btn-add-option')[0]);
    });

    it('each need a text if there are several, instead of being dropped', async () => {
      await show('2099-06-01T09:00:00+01:00');
      await click('.btn-add-option');
      expect(fields().validate()).toBe('Please enter a button text for option 2, or remove it.');
      typeIn('.option-text', 'Watch', 1);
      expect(fields().validate()).toBeNull();
      typeIn('.option-text', '  ', 0);
      expect(fields().validate()).toBe('Please enter a button text for option 1, or remove it.');
    });

    it('have a label for each field, a name for each group and one for each button to remove', async () => {
      await edit([short, long], 'padel');
      const labels = all('.option input').map(field => field.labels![0].textContent!.replace(/\s+/g, ' ').trim());
      const each = ['Button text', 'Maximum number of people (optional)', 'Price per player (optional)'];
      expect(labels).toEqual([...each, ...each]);
      const name = (group: HTMLElement) => el().querySelector(`#${group.getAttribute('aria-labelledby')}`)!.textContent;
      expect(all('.option[role=group]').map(name)).toEqual(['Option 1', 'Option 2']);
      expect(all('.btn-remove-option').map(button => button.getAttribute('aria-label'))).toEqual(['Remove option 1', 'Remove option 2']);
      for (const field of all('.option input[aria-describedby]')) {
        for (const id of field.getAttribute('aria-describedby')!.split(' ')) expect(el().querySelector(`#${id}`)).withContext(id).not.toBeNull();
      }
    });

    it('say that the organiser of a new event takes the first one', async () => {
      await show('2099-06-01T09:00:00+01:00');
      expect(visible()).toContain('You join automatically and count towards the maximum.');
      await click('.btn-add-option');
      expect(visible()).toContain('You take the first option automatically and count towards its maximum. You can switch to another one');
      expect(visible()).not.toContain('If you remove one');
    });

    it("don't say that for an existing event, but what happens to the people", async () => {
      await edit([short, long]);
      expect(visible()).not.toContain('You take the first option');
      expect(visible()).toContain('The organiser counts towards the maximum of the option they have.');
      expect(visible()).toContain('If you reword an option, the people who chose it keep it. If you remove one, its people move to the first option.');
      await click('.btn-remove-option', 1);
      expect(visible()).toContain('its people move to the first option');
    });

    it('have an optional maximum, from 2 for the first and from 1 for the others', async () => {
      await show('2099-06-01T09:00:00+01:00');
      for (const value of ['1', '0', '-3', '2.5', '10001', '1,000', 'four']) {
        typeIn('.option-max', value);
        expect(fields().validate()).withContext(value).toBe('The maximum number of people must be a whole number between 2 and 10000, or empty for no limit.');
        expect(all('.option-max')[0].value).toBe(value);
      }
      typeIn('.option-max', '2');
      await click('.btn-add-option');
      typeIn('.option-text', 'Bring the balls', 1);
      typeIn('.option-max', '1', 1);
      expect(fields().validate()).toBeNull();
      expect(fields().options.map(({ max_attendees }) => max_attendees)).toEqual([2, 1]);
      typeIn('.option-max', '0', 1);
      expect(fields().validate()).toContain('for option 2 must be a whole number between 1 and 10000');
      typeIn('.option-max', '1');
      expect(fields().validate()).toContain('for option 1 must be a whole number between 2 and 10000');
    });

    it('only accept prices above 0 and up to 1000 with two decimals', async () => {
      await show('2099-06-01T09:00:00+01:00', undefined, {}, 'padel');
      for (const value of ['0', '0,00', '-3', '1000.01', '1001', '1e1', '6,50 €', '1,000.50', 'six']) {
        typeIn('.option-price', value);
        expect(fields().validate()).withContext(value).toBe('The price per player must be a number above 0, up to 1000, such as 6.50. You can also leave it empty.');
      }
      for (const value of ['6.505', '1,000']) {
        typeIn('.option-price', value);
        expect(fields().validate()).withContext(value).toBe('The price per player can only have two decimals, such as 6.50.');
      }
      for (const [value, price] of [['6,50', 6.5], [' 6 ', 6], ['0.01', 0.01], ['1000', 1000], ['', null]] as const) {
        typeIn('.option-price', value);
        expect(fields().validate()).toBeNull();
        expect(fields().options[0].price_per_player).toBe(price);
      }
      await click('.btn-add-option');
      typeIn('.option-text', 'Watch', 1);
      typeIn('.option-price', '0', 1);
      expect(fields().validate()).toContain('The price per player for option 2 must be');
    });

    it('say that nobody is removed when a maximum is lower than the number of people', async () => {
      const hints = () => all('.option-low').map(hint => hint.textContent!);
      await edit([short]);
      for (const value of ['', '5', '1']) {
        typeIn('.option-max', value);
        expect(hints()).withContext(value).toEqual(['']);
      }
      typeIn('.option-max', '4');
      expect(hints()).toEqual(['5 people have already joined. Nobody will be removed, but nobody else can join until there is room.']);
    });

    it('count the people of a removed one with the first', async () => {
      const hints = () => all('.option-low').map(hint => hint.textContent!);
      await edit([short, long, extra]);
      expect(hints()).toEqual(['', '', '']);
      typeIn('.option-max', '2', 1);
      expect(hints()[1]).toContain('This option will have 3 people, more than its maximum. Nobody will be removed');
      typeIn('.option-max', '6');
      expect(hints()[0]).toBe('');
      await click('.btn-remove-option', 1);
      expect(hints()).toEqual([jasmine.stringContaining('This option will have 8 people, more than its maximum.'), '']);
    });
  });
});
