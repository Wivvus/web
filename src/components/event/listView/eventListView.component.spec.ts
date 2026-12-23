import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EventsListViewComponent } from './eventListView.component';
import { Event } from '../../../models/event.model';

describe('EventsListViewComponent', () => {
  let fixture: ComponentFixture<EventsListViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventsListViewComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(EventsListViewComponent);
  });

  function chipsFor(fields: Partial<Event>): string[] {
    fixture.componentInstance.event = Object.assign(new Event(), fields);
    fixture.detectChanges();
    const chips = (fixture.nativeElement as HTMLElement).querySelectorAll('.meta-chip');
    return Array.from(chips).map(chip => chip.textContent!.trim());
  }

  it('shows the attendee count when the event has no distance or pace', () => {
    expect(chipsFor({ attendee_count: 1 })).toEqual(['1 attending']);
  });

  it('shows the attendee count when nobody is attending', () => {
    expect(chipsFor({ attendee_count: 0 })).toEqual(['0 attending']);
  });

  it('shows the attendee count after the distance and pace', () => {
    expect(chipsFor({ distance_km: 10, all_paces: true, attendee_count: 12 }))
      .toEqual(['10 km', 'All paces welcome', '12 attending']);
  });

  it('links the whole card to the run', () => {
    fixture.componentInstance.event = Object.assign(new Event(), { id: 7, name: 'Hill reps' });
    fixture.detectChanges();
    const card = (fixture.nativeElement as HTMLElement).firstElementChild!;
    expect(card.matches('a.event-card')).toBeTrue();
    expect(card.getAttribute('href')).toBe('/run/7');
    expect(card.querySelector('.event-name')!.textContent).toBe('Hill reps');
  });
});
