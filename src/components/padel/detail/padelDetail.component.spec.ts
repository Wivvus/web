import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { Event, PadelDetails, SignUpOption, plainOption } from '../../../models/event.model';
import { PadelDetailComponent } from './padelDetail.component';

describe('PadelDetailComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: Router;
  let fixture: ComponentFixture<PadelDetailComponent>;

  const details: PadelDetails = {
    all_levels: false, level_min: 3.4, level_max: 3.9, duration_minutes: 90,
    court_booked: true, court_venue: 'Club Padel Sants', court_name: 'court 3', currency: 'EUR',
  };
  const priced: SignUpOption = { ...plainOption(), price_per_player: 6.5 };
  const unpriced = plainOption();
  const missing = "We couldn't load the details of this padel event, including whether there is anything to pay. Please reload the page.";
  /** In the format of the browser that runs the tests. */
  const price = (6.5).toLocaleString(undefined, { style: 'currency', currency: 'EUR' });
  const level = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 1 });

  function open(padel?: PadelDetails, sign_up_options = [priced], changes: Partial<Event> = {}): void {
    api.getEvent.and.returnValue(of({
      ...new Event(), id: 7, sport: 'padel' as const, name: 'Friday padel', creator_name: 'Ana',
      start_time: '2099-07-01T09:30:00+02:00', timezone: 'Europe/Madrid', distance_km: 0, padel, sign_up_options, ...changes,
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
  const priceLine = () => el().querySelector('.attend-section .price-line, .attend-section .price-missing')!.textContent;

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
    expect(others).toEqual({ 'Level': `${level(3.4)} to ${level(3.9)}`, 'Length': '90 min', 'Court': 'Club Padel Sants, court 3', 'Price per player': price });
  });

  it('shows that all levels are welcome, no court is booked and the price is unknown', () => {
    open({ all_levels: true, level_min: null, level_max: null, duration_minutes: 60, court_booked: false, court_venue: '', court_name: '', currency: '' }, [unpriced]);
    const { When, ...others } = stats();
    expect(others).toEqual({ 'Level': 'All levels welcome', 'Length': '60 min', 'Court': 'Not booked yet', 'Price per player': 'Unknown price' });
    expect(priceLine()).toBe('Unknown price');
    expect(el().textContent).not.toContain(missing);
  });

  it('shows that there is nothing to pay if a court is booked', () => {
    open({ ...details, currency: '' }, [unpriced]);
    expect(stats()['Price per player']).toBe('Nothing to pay');
    expect(priceLine()).toBe('Nothing to pay');
  });

  it('shows the price above the buttons to join, also if no court is booked', () => {
    open({ ...details, court_booked: false, court_venue: '', court_name: '' });
    expect(stats()['Court']).toBe('Not booked yet');
    expect(stats()['Price per player']).toBe(price);
    expect(priceLine()).toBe(`Price per player: ${price}`);
  });

  it('shows the price of each option below its button', () => {
    const options = [{ ...priced, id: 1, text: 'Join event', max_attendees: 4, attendee_count: 4 }, { ...unpriced, id: 2, text: 'Just to watch' }];
    const shown = () => Array.from(el().querySelectorAll('.attend-options li'), option =>
      Array.from(option.querySelectorAll('button, p'), child => child.textContent!.replace(/\s+/g, ' ').trim()));
    open(details, options);
    expect(shown()).toEqual([
      ['Join event', `Price per player: ${price}`, 'Full 4 of 4 places taken'], ['Just to watch', 'Nothing to pay'],
    ]);
    expect(stats()['Price per player']).toBe('Depends on the option');
    expect(el().querySelector('.price-line')).toBeNull();

    open({ ...details, court_booked: false, court_venue: '', court_name: '' }, options);
    expect(shown()[1]).toEqual(['Just to watch', 'Unknown price']);
  });

  it('sums up the price if it is the same for every option', () => {
    open(details, [{ ...priced, id: 1, text: 'Left' }, { ...priced, id: 2, text: 'Right' }]);
    expect(stats()['Price per player']).toBe(price);
  });

  it('shows the price right above the button to join, also when full', () => {
    for (const max_attendees of [null, 4]) {
      open(details, [{ ...priced, max_attendees, attendee_count: 4 }]);
      expect(el().querySelector('.price-line')!.nextElementSibling!.matches('.btn-attend')).toBeTrue();
    }
  });

  it('shows the court as plain text', () => {
    const court_venue = '<b>Sants</b> <img src=x onerror=alert(1)>';
    const court_name = '<a href="https://example.com">3</a> https://example.com';
    open({ ...details, court_venue, court_name });
    expect(stats()['Court']).toBe(`${court_venue}, ${court_name}`);
    expect(el().querySelector('.court b, .court img, .court a')).toBeNull();
  });

  it("says so if the details couldn't be loaded, and lets people join", () => {
    open(undefined);
    expect(Object.keys(stats())).toEqual(['When']);
    expect(el().querySelector('.detail-stats .details-missing')!.textContent).toBe(missing);
    expect(priceLine()).toBe(missing);
    expect(el().textContent).not.toMatch(/nothing to pay|unknown/i);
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
