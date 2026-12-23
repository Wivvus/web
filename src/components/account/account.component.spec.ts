import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { AuthService } from '../../services/authentication/auth.service';
import { MetricsService } from '../../services/metrics/metrics.service';
import { Event, Sport } from '../../models/event.model';
import { AccountComponent } from './account.component';

describe('AccountComponent events', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;
  let fixture: ComponentFixture<AccountComponent>;

  const event = (id: number, sport: Sport): Event => ({ ...new Event(), id, sport, name: `My ${sport}`, start_time: '2099-07-01T09:30:00Z' });
  const rows = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.event-card'));

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getUserProfile', 'getUserEvents', 'getAttendees', 'deleteEvent']);
    api.getUserProfile.and.returnValue(of({ name: 'Ana', email: '', picture: '', role: '' }));
    api.getUserEvents.and.returnValue(of([event(1, 'run'), event(2, 'ride')]));
    api.getAttendees.and.returnValue(of({ attendees: [], is_attending: true, my_option_id: null }));
    api.deleteEvent.and.returnValue(of({}));
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventDeleted']);
    TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { getProvider: () => 'local', getUser: () => null, isAuthenticated: () => true } },
      ],
    });
    fixture = TestBed.createComponent(AccountComponent);
    fixture.componentInstance.switchSection('events');
    fixture.detectChanges();
  });

  it('labels each event with its sport', () => {
    expect(rows().map(row => row.querySelector('svg')!.getAttribute('aria-label'))).toEqual(['Run', 'Ride']);
  });

  for (const [index, id, sport] of [[0, 1, 'run'], [1, 2, 'ride']] as const) {
    it(`uses the ${sport} pages and endpoints for a ${sport}`, () => {
      spyOn(window, 'confirm').and.returnValue(true);
      const click = (action: string) => rows()[index].querySelector<HTMLButtonElement>(`.btn-row-${action}`)!.click();
      click('view');
      expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, id]);
      click('edit');
      expect(router.navigate).toHaveBeenCalledWith([`/${sport}`, id, 'edit']);
      click('expand');
      expect(api.getAttendees).toHaveBeenCalledOnceWith(id, sport);
      click('delete');
      expect(api.deleteEvent).toHaveBeenCalledOnceWith(id, sport);
      expect(metrics.eventDeleted).toHaveBeenCalledOnceWith(id, sport);
    });
  }
});
