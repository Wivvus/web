import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../services/api/api.service';
import { AuthService } from '../../../services/authentication/auth.service';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { Event } from '../../../models/event.model';
import { EditEventComponent } from './editEvent.component';

describe('EditEventComponent', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let metrics: jasmine.SpyObj<MetricsService>;

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getEvent', 'updateEvent']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    metrics = jasmine.createSpyObj('MetricsService', ['eventEdited']);
    TestBed.configureTestingModule({
      imports: [EditEventComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Router, useValue: router },
        { provide: MetricsService, useValue: metrics },
        { provide: AuthService, useValue: { getUser: () => ({ db_id: 1 }), isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
  });

  it('keeps the start time and options when saving a run', () => {
    const run: Event = {
      ...new Event(), id: 7, name: 'Park run', creator_id: 1, start_time: '2099-07-01T09:30:00+02:00',
      timezone: 'Europe/Madrid', location: { lat: 40.4, long: -3.7 }, options: [{ id: 3, text: '5km' }],
    };
    api.getEvent.and.returnValue(of(run));
    api.updateEvent.and.returnValue(of(run));
    const fixture = TestBed.createComponent(EditEventComponent);
    fixture.detectChanges();
    fixture.componentInstance.onSubmit();

    const [id, event, options] = api.updateEvent.calls.mostRecent().args;
    expect([id, event.start_time_local, options]).toEqual([7, '2099-07-01T09:30', ['5km']]);
    expect(metrics.eventEdited).toHaveBeenCalledWith(7, 'run');
    expect(router.navigate).toHaveBeenCalledWith(['/run', 7]);
  });

  it("sends a ride to the ride's edit page", () => {
    api.getEvent.and.returnValue(throwError(() => ({ status: 404, error: { error: 'event not found', sport: 'ride' } })));
    TestBed.createComponent(EditEventComponent).detectChanges();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/ride', 7, 'edit'], { replaceUrl: true });
  });
});
