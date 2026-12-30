import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EventFilters, SportFilter } from '../../../models/event.model';
import { EventFiltersComponent } from './eventFilters.component';

describe('EventFiltersComponent', () => {
  let fixture: ComponentFixture<EventFiltersComponent>;
  let emitted: EventFilters[];

  function open(sport: SportFilter, filters: EventFilters = {}): void {
    fixture = TestBed.createComponent(EventFiltersComponent);
    fixture.componentRef.setInput('sport', sport);
    fixture.componentRef.setInput('filters', filters);
    emitted = [];
    fixture.componentInstance.filtersChange.subscribe(f => emitted.push(f));
    fixture.detectChanges();
    fixture.componentInstance.collapsed = false;
    fixture.detectChanges();
  }

  const labels = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.filter-label')).map(l => l.textContent);
  const values = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.range-values')).map(v => v.textContent);
  const clear = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('.btn-clear');

  it('offers the filters that suit the sport', () => {
    open('all');
    expect(labels()).toEqual(['Length (km)', 'From date']);
    fixture.componentRef.setInput('sport', 'run');
    fixture.detectChanges();
    expect(labels()).toEqual(['Run length (km)', 'Pace (min/km)', 'From date']);
    fixture.componentRef.setInput('sport', 'ride');
    fixture.detectChanges();
    expect(labels()).toEqual(['Ride length (km)', 'Avg speed (km/h)', 'Ride type', 'From date']);
    fixture.componentRef.setInput('sport', 'padel');
    fixture.detectChanges();
    expect(labels()).toEqual(['Your level (1.0 to 7.0)', 'From date']);
  });

  const levelInput = (): HTMLInputElement => fixture.nativeElement.querySelector('#filter-level');
  const levelProblem = () => fixture.nativeElement.querySelector('#filter-level-error').textContent;
  /** Types without leaving the field. */
  function type(value: string): void {
    levelInput().value = value;
    levelInput().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  function enter(value: string): void {
    type(value);
    levelInput().dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('emits the level once it is entered, or nothing for any level', () => {
    open('padel');
    expect([levelInput().type, levelInput().inputMode, levelInput().value]).toEqual(['text', 'decimal', '']);
    for (const value of ['3', '3.', '3.5']) type(value);
    expect(emitted).toEqual([]);
    for (const value of ['3.5', '3,4', ' 1 ', '7.0', '']) enter(value);
    expect(emitted).toEqual([{ level: 3.5 }, { level: 3.4 }, { level: 1 }, { level: 7 }, {}]);
  });

  it('never emits a wrong level, and says what is wrong', () => {
    open('padel', { dateFrom: '2099-01-01' });
    expect(levelInput().getAttribute('aria-describedby')).toBe('filter-level-error');
    for (const [value, problem] of [
      ['0.9', 'from 1.0 to 7.0'], ['7,1', 'from 1.0 to 7.0'], ['-3', 'from 1.0 to 7.0'], ['abc', 'must be a number'], ['3,45', 'one decimal'],
    ]) {
      enter('3.5');
      expect(levelProblem()).toBe('');
      enter(value);
      expect(levelProblem()).withContext(value).toContain(problem);
      expect(emitted.at(-1)).withContext(value).toEqual({ dateFrom: '2099-01-01' });
    }
  });

  it('keeps a wrong level and its message on other tabs, and clears both', async () => {
    open('padel', { dateFrom: '2099-01-01' });
    enter('abc');
    for (const sport of ['run', 'padel']) {
      fixture.componentRef.setInput('sport', sport);
      fixture.detectChanges();
      await fixture.whenStable();
    }
    expect([levelInput().value, levelProblem()]).toEqual(['abc', 'Your level must be a number from 1.0 to 7.0.']);
    clear()!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect([levelInput().value, levelProblem()]).toEqual(['', '']);
    expect(emitted.at(-1)).toEqual({});
  });

  it('starts with the level it is given, and keeps the length of the other tabs', async () => {
    open('padel', { level: 3.5, minLength: 5 });
    await fixture.whenStable();
    expect(levelInput().value).toMatch(/^3[.,]5$/);
    enter('');
    expect(emitted).toEqual([{ minLength: 5 }]);
    expect(clear()).toBeNull();
  });

  it('emits the speed and ride type', () => {
    open('ride');
    const input: HTMLInputElement = fixture.nativeElement.querySelector('[aria-label^="Minimum average speed"]');
    input.value = '25';
    input.dispatchEvent(new Event('input'));
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    select.value = 'gravel';
    select.dispatchEvent(new Event('change'));
    expect(emitted).toEqual([{ minSpeed: 25 }, { minSpeed: 25, rideType: 'gravel' }]);
  });

  it('starts with the values it is given', () => {
    open('run', { minLength: 5, maxPace: 6, dateFrom: '2099-01-01' });
    expect(values()).toEqual(['5 – 50', '3 – 6']);
    expect(fixture.componentInstance.dateFrom).toBe('2099-01-01');
  });

  it('goes back to any level when cleared', async () => {
    open('padel', { level: 3.5 });
    await fixture.whenStable();
    clear()!.click();
    expect(emitted).toEqual([{}]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(levelInput().value).toBe('');
  });

  it('only counts filters offered for the sport as active, but clears them all', () => {
    open('all', { rideType: 'road' });
    expect(clear()).toBeNull();
    fixture.componentRef.setInput('sport', 'ride');
    fixture.detectChanges();
    clear()!.click();
    expect(emitted).toEqual([{}]);
  });
});
