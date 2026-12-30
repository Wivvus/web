import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, PadelDetails } from '../../../models/event.model';
import { PadelDetailComponent } from './padelDetail.component';

describe('PadelDetailComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: Router;
  let fixture: ComponentFixture<PadelDetailComponent>;

  const details: PadelDetails = { level: 'intermediate', duration_minutes: 90, court_booked: true, court_payment: true, court_cost: '€6 each' };
  const missing = "We couldn't load the details of this padel event, including whether there is anything to pay. Please reload the page.";
  const unknownCost = "Something to pay (the organiser hasn't said how much)";

  function open(padel?: PadelDetails, changes: Partial<Event> = {}): void {
    api.getEvent.and.returnValue(of({
      ...new Event(), id: 7, sport: 'padel' as const, name: 'Friday padel', creator_name: 'Ana',
      start_time: '2099-07-01T09:30:00+02:00', timezone: 'Europe/Madrid', distance_km: 0, padel, ...changes,
    }));
    fixture = TestBed.createComponent(PadelDetailComponent);
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  function stats(): Record<string, string> {
    return Object.fromEntries(Array.from(el().querySelectorAll('event-stat'), stat => [
      stat.querySelector('.stat-label')!.textContent!, stat.querySelector('.stat-value')!.textContent!.trim(),
    ]));
  }
  /** What is just above the buttons to join. */
  const courtLine = () => el().querySelector('.attend-section .court-line')!.textContent;

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getEvent', 'getRatings']);
    api.getRatings.and.returnValue(of({ ratings: [], average: null }));
    TestBed.configureTestingModule({
      imports: [PadelDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { getUser: () => null, isAuthenticated: () => false } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({}) } } },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  });

  it('shows the stats without a distance, with the start in the timezone of the event', () => {
    open(details);
    expect(api.getEvent).toHaveBeenCalledOnceWith(7, 'padel');
    const { When, ...others } = stats();
    expect(When).toMatch(/0?9:30/);
    expect(others).toEqual({ 'Level': 'Intermediate', 'Length': '90 min', 'Court': 'Booked', 'Court cost': '€6 each' });
  });

  for (const court_booked of [true, false]) {
    for (const [court_payment, court_cost, cost] of [
      [false, '', 'Nothing to pay'],
      [true, '', unknownCost],
      [true, '€6 Each', '€6 Each'],
    ] as [boolean, string, string][]) {
      it(`shows the court with ${JSON.stringify({ court_booked, court_payment, court_cost })}`, () => {
        open({ ...details, court_booked, court_payment, court_cost });
        expect(stats()['Court']).toBe(court_booked ? 'Booked' : 'Not booked yet');
        expect(stats()['Court cost']).toBe(cost);
        expect(courtLine()).toBe(`Court cost: ${cost}`);
        expect(el().textContent).not.toContain(missing);
      });
    }
  }

  for (const [name, changes] of [
    ['without options', {}],
    ['with options', { options: [{ id: 1, text: 'Left' }, { id: 2, text: 'Right' }] }],
    ['when full', { max_attendees: 4, attendee_count: 4 }],
  ] as [string, Partial<Event>][]) {
    it(`shows the court cost right above the buttons to join, ${name}`, () => {
      open(details, changes);
      const next = el().querySelector('.court-line')!.nextElementSibling!;
      expect(next.matches('.btn-attend, .attend-options')).toBeTrue();
    });
  }

  it('shows the cost as plain text', () => {
    const court_cost = '<b>€6</b> <img src=x onerror=alert(1)> https://example.com';
    open({ ...details, court_cost });
    expect(stats()['Court cost']).toBe(court_cost);
    expect(courtLine()).toBe(`Court cost: ${court_cost}`);
    expect(el().querySelector('.court-cost b, .court-cost img, .court-cost a, .court-line *')).toBeNull();
  });

  it("says so if the details couldn't be loaded, and lets people join", () => {
    open(undefined);
    expect(Object.keys(stats())).toEqual(['When']);
    expect(el().querySelector('.detail-stats .details-missing')!.textContent).toBe(missing);
    expect(courtLine()).toBe(missing);
    expect(el().textContent).not.toMatch(/nothing to pay/i);
    expect(el().querySelector<HTMLButtonElement>('.btn-attend')!.disabled).toBeFalse();
  });

  for (const sport of ['run', 'ride']) {
    it(`sends a ${sport} to its own page`, () => {
      spyOnProperty(router, 'url').and.returnValue('/padel/7');
      api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport } })));
      TestBed.createComponent(PadelDetailComponent).detectChanges();
      expect(router.navigateByUrl).toHaveBeenCalledOnceWith(`/${sport}/7`, { replaceUrl: true });
      expect(router.navigate).not.toHaveBeenCalled();
    });
  }

  it('shows that an event does not exist', () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found' } })));
    fixture = TestBed.createComponent(PadelDetailComponent);
    fixture.detectChanges();
    expect(el().textContent).toContain('Padel Event Not Found');
  });

  it('goes home if the event cannot be loaded', () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 500, error: { error: 'failed to load event' } })));
    TestBed.createComponent(PadelDetailComponent).detectChanges();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/']);
  });
});
