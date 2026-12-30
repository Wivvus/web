import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { EventLoadErrorService } from '../../../services/event-load-error/event-load-error.service';
import { Event } from '../../../models/event.model';
import { formatCourtCost, formatPadelLength, formatPadelLevel } from '../../../utils/event-stats';
import { EventPageComponent } from '../../event/page/eventPage.component';
import { EventStatComponent } from '../../event/stat/eventStat.component';
import { NotFoundComponent } from '../../not-found/notFound.component';

@Component({
  selector: 'padel-detail',
  standalone: true,
  imports: [CommonModule, EventPageComponent, EventStatComponent, NotFoundComponent],
  templateUrl: './padelDetail.template.html',
  styleUrl: './padelDetail.style.less'
})
export class PadelDetailComponent implements OnInit {
  event?: Event;
  notFound = false;
  level = '';
  length = '';
  /** Empty if it couldn't be loaded, which the page has to say. */
  courtCost = '';
  private destroyRef = inject(DestroyRef);

  constructor(
    private activatedRoute: ActivatedRoute,
    private apiService: ApiService,
    private loadError: EventLoadErrorService
  ) {}

  ngOnInit(): void {
    const id = Number(this.activatedRoute.snapshot.paramMap.get('id'));
    // A late response must not add this event's details to the next page.
    this.apiService.getEvent(id, 'padel').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        this.event = event;
        this.level = formatPadelLevel(event);
        this.length = formatPadelLength(event);
        this.courtCost = formatCourtCost(event);
      },
      error: err => this.notFound = this.loadError.handle(err)
    });
  }
}
