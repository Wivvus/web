import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { Event, Sport } from '../../../models/event.model';
import { EventPageComponent } from './eventPage.component';

describe('EventPageComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let userId: number | null;
  let fixture: ComponentFixture<EventPageComponent>;

  const future = '2099-07-01T09:30:00+02:00';
  const past = '2020-07-01T09:30:00+02:00';
  const text = () => fixture.nativeElement.textContent;
  const button = (selector: string): HTMLButtonElement => fixture.nativeElement.querySelector(selector);

  function open(sport: Sport, overrides: Partial<Event> = {}, query: Record<string, string> = {}): void {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    fixture = TestBed.createComponent(EventPageComponent);
    fixture.componentInstance.sport = sport;
    fixture.componentInstance.event = {
      ...new Event(), id: 7, sport, name: 'Sunday outing', creator_id: 1, creator_name: 'Ana',
      start_time: future, timezone: 'Europe/Madrid', location: { lat: 40.4, long: -3.7 }, ...overrides,
    };
    fixture.detectChanges();
  }

  function attending(isAttending: boolean): void {
    api.getAttendees.and.returnValue(of({
      attendees: isAttending ? [{ name: 'Ben', avatar_url: '' }] : [], is_attending: isAttending, my_option_id: null,
    }));
  }

  beforeEach(() => {
    userId = 2;
    api = jasmine.createSpyObj('ApiService', ['getRatings', 'getAttendees', 'attend', 'dropAttendance', 'deleteEvent']);
    api.getRatings.and.returnValue(of({ ratings: [], average: null }));
    api.attend.and.returnValue(of({}));
    api.dropAttendance.and.returnValue(of({}));
    api.deleteEvent.and.returnValue(of({}));
    attending(false);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventViewed', 'eventDropped', 'eventDeleted']);
    TestBed.configureTestingModule({
      imports: [EventPageComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: SeoService, useValue: jasmine.createSpyObj('SeoService', ['setEvent', 'removeStructuredData']) },
        { provide: AuthService, useValue: { getUser: () => userId && { db_id: userId }, isAuthenticated: () => !!userId } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  for (const sport of ['run', 'ride'] as Sport[]) {
    describe(`for a ${sport}`, () => {
      const other = sport === 'run' ? /\brid(e|er|ers)\b/i : /\brun(ner|ners)?\b/i;

      it('joins and drops out', () => {
        open(sport);
        expect(metrics.eventViewed).toHaveBeenCalledWith(7, 'Sunday outing', sport);
        expect(api.getRatings).toHaveBeenCalledWith(7, sport);
        expect(button('.btn-attend').textContent).toBe(`Join this ${sport}`);
        attending(true);
        button('.btn-attend').click();
        fixture.detectChanges();
        expect(api.attend).toHaveBeenCalledOnceWith(7, undefined, sport);
        expect(api.getAttendees).toHaveBeenCalledWith(7, sport);
        expect(text()).toContain(`1 ${sport === 'run' ? 'runner' : 'rider'} attending`);

        button('.btn-drop').click();
        expect(api.dropAttendance).toHaveBeenCalledOnceWith(7, sport);
        expect(metrics.eventDropped).toHaveBeenCalledOnceWith(7, sport);
        expect(text()).not.toMatch(other);
      });

      it('links to its own page when sharing and in calendars', () => {
        open(sport);
        const page = fixture.componentInstance;
        expect(page.shareUrl).toBe(sport === 'run' ? 'https://run.wivvus.com/7' : 'https://wivvus.com/ride/7');
        expect(page.shareText).toContain(page.shareUrl);
        expect(page.shareText).not.toMatch(sport === 'run' ? /\bride\b/i : /\brun\b/i);
        expect(new URL(page.googleCalendarUrl!).searchParams.get('details')).toBe(`https://wivvus.com/${sport}/7`);
      });

      it('escapes the name in the calendar file', async () => {
        open(sport, { name: 'Hills, coffee; cake \\o/\r\nATTENDEE:x' });
        const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
        spyOn(HTMLAnchorElement.prototype, 'click');
        fixture.componentInstance.downloadIcs();
        const lines = (await (createUrl.calls.mostRecent().args[0] as Blob).text()).split('\r\n');
        expect(lines).toContain('SUMMARY:wivvus.com - Hills\\, coffee\\; cake \\\\o/\\nATTENDEE:x');
        expect(lines).toContain(`DESCRIPTION:https://wivvus.com/${sport}/7`);
        expect(lines.some(line => line.startsWith('ATTENDEE'))).toBeFalse();
      });

      it('returns after logging in to join', () => {
        userId = null;
        open(sport);
        button('.btn-attend').click();
        expect(router.navigate).toHaveBeenCalledOnceWith(['/login'], {
          queryParams: { returnUrl: `/${sport}/7?attend=true`, message: `Login to join a ${sport}` }
        });
        expect(api.getAttendees).not.toHaveBeenCalled();
      });

      it('joins automatically once when asked to', () => {
        open(sport, {}, { attend: 'true' });
        expect(api.attend).toHaveBeenCalledOnceWith(7, null, sport);
      });

      it('lets its creator edit and delete it', () => {
        userId = 1;
        open(sport);
        button('.btn-edit').click();
        expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, 7, 'edit']);
        spyOn(window, 'confirm').and.returnValue(true);
        button('.btn-delete').click();
        expect(api.deleteEvent).toHaveBeenCalledOnceWith(7, sport);
        expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(7, sport);
        expect(router.navigate).toHaveBeenCalledWith(['/']);
        expect(text()).not.toMatch(other);
      });

      it('offers attendees a review once it has taken place', () => {
        attending(true);
        open(sport, { start_time: past });
        fixture.detectChanges();
        expect(text()).toContain(`This ${sport} has already taken place.`);
        expect(button('.btn-drop').disabled).toBeTrue();
        button('.btn-rate').click();
        expect(router.navigate).toHaveBeenCalledOnceWith([`/${sport}`, 7, 'review']);
        expect(text()).not.toMatch(other);
      });
    });
  }
});
