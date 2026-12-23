import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { SportRedirectService } from '../../../services/sport-redirect/sport-redirect.service';
import { Event } from '../../../models/event.model';
import { formatRideType, formatSpeed } from '../../../utils/event-stats';
import { EventPageComponent } from '../../event/page/eventPage.component';
import { EventStatComponent } from '../../event/stat/eventStat.component';

@Component({
  selector: 'ride-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent],
  templateUrl: './rideDetail.template.html',
  styleUrl: './rideDetail.style.less'
})
export class RideDetailComponent implements OnInit {
  event?: Event;
  speed = '';
  rideType = '';
  route: { url: string, site: string } | null = null;
  private platformId = inject(PLATFORM_ID);

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private sportRedirect: SportRedirectService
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
      error: err => {
        if (this.sportRedirect.redirect(err)) return;
        if (isPlatformBrowser(this.platformId)) this.router.navigate(['/']);
      }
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
