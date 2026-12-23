import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { EventLoadErrorService } from '../../../services/event-load-error/event-load-error.service';
import { Event } from '../../../models/event.model';
import { formatPace } from '../../../utils/event-stats';
import { EventPageComponent } from '../page/eventPage.component';
import { EventStatComponent } from '../stat/eventStat.component';
import { NotFoundComponent } from '../../not-found/notFound.component';

@Component({
  selector: 'event-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent, NotFoundComponent],
  templateUrl: './eventDetail.template.html',
  styleUrl: './eventDetail.style.less'
})
export class EventDetailComponent implements OnInit {
  event?: Event;
  notFound = false;
  pace = '';

  constructor(
    private route: ActivatedRoute,
    private apiService: ApiService,
    private loadError: EventLoadErrorService
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.apiService.getEvent(id).subscribe({
      next: event => {
        this.event = event;
        this.pace = formatPace(event);
      },
      error: err => this.notFound = this.loadError.handle(err)
    });
  }
}
