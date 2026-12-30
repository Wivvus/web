import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { EVENT_NOUNS, Event, SPORTS, Sport } from '../../../models/event.model';
import { EventReviewComponent } from './eventReview.component';

describe('EventReviewComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let fixture: ComponentFixture<EventReviewComponent>;

  function open(sport: Sport): void {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), data: { sport } } } });
    fixture = TestBed.createComponent(EventReviewComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getEvent', 'rateEvent']);
    router = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl'], { url: '/run/7/review?from=email' });
    TestBed.configureTestingModule({
      imports: [EventReviewComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { getUser: () => ({ db_id: 2 }), isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
  });

  for (const sport of SPORTS) {
    const noun = EVENT_NOUNS[sport];

    it(`rates a ${sport} and goes back to it`, () => {
      api.getEvent.and.returnValue(of({ ...new Event(), id: 7, name: 'Sunday outing', creator_id: 1, start_time: '2020-07-01T09:30:00Z' }));
      api.rateEvent.and.returnValue(of({}));
      open(sport);
      expect(api.getEvent).toHaveBeenCalledOnceWith(7, sport);
      expect(fixture.nativeElement.textContent).toContain(`Rate this ${noun}`);
      fixture.componentInstance.setRating(4);
      fixture.componentInstance.submit();
      fixture.detectChanges();
      expect(api.rateEvent).toHaveBeenCalledOnceWith(7, 4, '', sport);
      expect(fixture.nativeElement.querySelector('.btn-back').textContent).toBe(`Back to ${noun}`);
      fixture.nativeElement.querySelector('.btn-back').click();
      expect(router.navigate).toHaveBeenCalledOnceWith([`/${sport}`, 7]);
    });

    it(`doesn't let organisers rate their own ${sport}`, () => {
      api.getEvent.and.returnValue(of({ ...new Event(), id: 7, creator_id: 2, start_time: '2020-07-01T09:30:00Z' }));
      open(sport);
      expect(fixture.nativeElement.querySelector('.review-owner-error p').textContent).toBe(`You can't rate your own ${noun}.`);
      expect(fixture.nativeElement.querySelector('.btn-back').textContent).toBe(`Back to ${noun}`);
      expect(fixture.nativeElement.querySelector('.review-card')).toBeNull();
    });
  }

  it("sends a ride to the ride's review page, keeping query parameters", () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport: 'ride' } })));
    open('run');
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/ride/7/review?from=email', { replaceUrl: true });
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
