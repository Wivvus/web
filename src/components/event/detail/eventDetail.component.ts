import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { SportRedirectService } from '../../../services/sport-redirect/sport-redirect.service';
import { Event } from '../../../models/event.model';
import { formatPace } from '../../../utils/event-stats';
import { EventPageComponent } from '../page/eventPage.component';
import { EventStatComponent } from '../stat/eventStat.component';

@Component({
  selector: 'event-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent],
  templateUrl: './eventDetail.template.html',
  styleUrl: './eventDetail.style.less'
})
export class EventDetailComponent implements OnInit {
  event?: Event;
  pace = '';
  private platformId = inject(PLATFORM_ID);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private sportRedirect: SportRedirectService
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.apiService.getEvent(id).subscribe({
      next: event => {
        this.event = event;
        this.pace = formatPace(event);
      },
      error: err => {
        if (this.sportRedirect.redirect(err)) return;
        if (isPlatformBrowser(this.platformId)) this.router.navigate(['/']);
      }
    });
  }
}
