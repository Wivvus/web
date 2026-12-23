import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { EventLoadErrorService } from '../../../services/event-load-error/event-load-error.service';
import { Event } from '../../../models/event.model';
import { formatRideType, formatSpeed } from '../../../utils/event-stats';
import { EventPageComponent } from '../../event/page/eventPage.component';
import { EventStatComponent } from '../../event/stat/eventStat.component';
import { NotFoundComponent } from '../../not-found/notFound.component';

@Component({
  selector: 'ride-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent, NotFoundComponent],
  templateUrl: './rideDetail.template.html',
  styleUrl: './rideDetail.style.less'
})
export class RideDetailComponent implements OnInit {
  event?: Event;
  notFound = false;
  speed = '';
  rideType = '';
  route: { url: string, site: string } | null = null;

  constructor(
    private activatedRoute: ActivatedRoute,
    private apiService: ApiService,
    private loadError: EventLoadErrorService
  ) {}

  ngOnInit(): void {
    const id = Number(this.activatedRoute.snapshot.paramMap.get('id'));
    this.apiService.getEvent(id, 'ride').subscribe({
      next: event => {
        this.event = event;
        this.speed = formatSpeed(event);
        this.rideType = formatRideType(event);
        this.route = this.parseRoute(event.ride?.route_url);
      },
      error: err => this.notFound = this.loadError.handle(err)
    });
  }

  /** The link comes from the creator, so only accept web addresses and show where it really goes. */
  private parseRoute(link?: string): { url: string, site: string } | null {
    try {
      const url = new URL(link ?? '');
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
      return { url: url.href, site: url.hostname.replace(/^www\./, '') };
    } catch {
      return null;
    }
  }
}
