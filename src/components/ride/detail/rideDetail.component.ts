import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { EventLoadErrorService } from '../../../services/event-load-error/event-load-error.service';
import { Event } from '../../../models/event.model';
import { formatRideType, formatSpeed } from '../../../utils/event-stats';
import { parseRouteLink, RouteLink } from '../../../utils/route-link';
import { EventPageComponent } from '../../event/page/eventPage.component';
import { EventStatComponent } from '../../event/stat/eventStat.component';
import { NotFoundComponent } from '../../not-found/notFound.component';
import { RideRouteComponent } from '../rideRoute/rideRoute.component';

@Component({
  selector: 'ride-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent, NotFoundComponent, RideRouteComponent],
  templateUrl: './rideDetail.template.html',
  styleUrl: './rideDetail.style.less'
})
export class RideDetailComponent implements OnInit {
  event?: Event;
  notFound = false;
  speed = '';
  rideType = '';
  routeLink: RouteLink | null = null;
  private destroyRef = inject(DestroyRef);

  constructor(
    private activatedRoute: ActivatedRoute,
    private apiService: ApiService,
    private loadError: EventLoadErrorService
  ) {}

  ngOnInit(): void {
    const id = Number(this.activatedRoute.snapshot.paramMap.get('id'));
    // A late response must not add this ride's details to the next page.
    this.apiService.getEvent(id, 'ride').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        this.event = event;
        this.speed = formatSpeed(event);
        this.rideType = formatRideType(event);
        this.routeLink = parseRouteLink(event.ride?.route_url);
      },
      error: err => this.notFound = this.loadError.handle(err)
    });
  }
}
