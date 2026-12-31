import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../services/api/api.service';
import { EventLoadErrorService } from '../../../services/event-load-error/event-load-error.service';
import { Event } from '../../../models/event.model';
import { formatCourt, formatPadelLength, formatPadelLevel, formatPadelPrice } from '../../../utils/event-stats';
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
  court = '';
  private destroyRef = inject(DestroyRef);

  constructor(
    private activatedRoute: ActivatedRoute,
    private apiService: ApiService,
    private loadError: EventLoadErrorService
  ) {}

  /** Empty if it couldn't be loaded, which the page has to say. The page reloads the options. */
  get price(): string {
    const prices = this.event!.sign_up_options.map(option => formatPadelPrice(this.event!, option));
    if (prices.includes('')) return '';
    return new Set(prices).size > 1 ? 'Depends on the option' : prices[0];
  }

  ngOnInit(): void {
    const id = Number(this.activatedRoute.snapshot.paramMap.get('id'));
    // A late response must not add this event's details to the next page.
    this.apiService.getEvent(id, 'padel').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: event => {
        this.event = event;
        this.level = formatPadelLevel(event);
        this.length = formatPadelLength(event);
        this.court = formatCourt(event);
      },
      error: err => this.notFound = this.loadError.handle(err)
    });
  }
}
