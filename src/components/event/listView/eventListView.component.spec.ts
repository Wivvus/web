import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EventsListViewComponent } from './eventListView.component';
import { Event, plainOption } from '../../../models/event.model';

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

  const limited = (attendee_count: number, max_attendees: number): Partial<Event> =>
    ({ attendee_count, sign_up_options: [{ ...plainOption(), attendee_count, max_attendees }] });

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

  it('shows the limit in the same chip, or that the event is full', () => {
    expect(chipsFor(limited(3, 8))).toEqual(['3 of 8 attending']);
    expect(chipsFor(limited(8, 8))).toEqual(['Full']);
    const free = { ...plainOption(), id: 2, text: 'Just to watch' };
    expect(chipsFor({ attendee_count: 8, sign_up_options: [...limited(8, 8).sign_up_options!, free] })).toEqual(['8 attending']);
  });

  it('shows the speed and ride type of a ride', () => {
    const ride = { avg_speed_kmh: 25, all_speeds: false, ride_type: 'gravel' as const, elevation_gain_m: 850, route_url: '' };
    expect(chipsFor({ sport: 'ride', distance_km: 40, ride, attendee_count: 2 })).toEqual(['40 km', '25 km/h', 'Gravel', '2 attending']);
  });

  it('shows the level and length of a padel event', () => {
    const padel = { all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 90, court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', currency: 'EUR' };
    expect(chipsFor({ sport: 'padel', padel, ...limited(4, 4) })).toEqual([jasmine.stringMatching(/^Level 3[.,]4–3[.,]9$/), '90 min', 'Full']);
    expect(chipsFor({ sport: 'padel', padel: undefined, ...limited(1, 4) })).toEqual(['1 of 4 attending']);
  });

  for (const [sport, label] of [['run', 'Run'], ['ride', 'Ride'], ['padel', 'Padel']] as const) {
    it(`labels a ${sport} and links the whole card to its page`, () => {
      chipsFor({ id: 7, sport, name: 'Hill reps' });
      const card = (fixture.nativeElement as HTMLElement).firstElementChild!;
      expect(card.matches('a.event-card')).toBeTrue();
      expect(card.getAttribute('href')).toBe(`/${sport}/7`);
      expect(card.querySelector('.event-name')!.textContent!.trim()).toBe('Hill reps');
      expect(card.querySelector('svg')!.getAttribute('aria-label')).toBe(label);
    });
  }
});
