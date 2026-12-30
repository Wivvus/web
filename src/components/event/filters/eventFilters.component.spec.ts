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
    expect(labels()).toEqual(['Level', 'From date']);
  });

  it('emits the level, or nothing for any level', () => {
    open('padel');
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(Array.from(select.options).map(option => option.text)).toEqual(['Any', 'Beginner', 'Intermediate', 'Advanced']);
    for (const value of ['advanced', '']) {
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    expect(emitted).toEqual([{ level: 'advanced' }, {}]);
  });

  it('starts with the level it is given, and keeps the length of the other tabs', async () => {
    open('padel', { level: 'beginner', minLength: 5 });
    await fixture.whenStable();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.selectedOptions[0].text).toBe('Beginner');
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(emitted).toEqual([{ minLength: 5 }]);
    fixture.detectChanges();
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
    open('padel', { level: 'beginner' });
    await fixture.whenStable();
    clear()!.click();
    expect(emitted).toEqual([{}]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('select').selectedOptions[0].text).toBe('Any');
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
