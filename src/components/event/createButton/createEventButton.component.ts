import { Component, Input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sport, SportFilter } from '../../../models/event.model';
import { SiteService } from '../../../services/site/site.service';

@Component({
  selector: 'create-event-button',
  standalone: true,
  imports: [RouterLink],
  templateUrl: "./createEventButton.template.html",
  styleUrl: "./createEventButton.style.less"
})
export class CreateEventButtonComponent {
  /** Which sport to offer. A site for a single sport only ever offers its own. */
  @Input() sport: SportFilter = 'all';
  private readonly site = inject(SiteService);

  offers(sport: Sport): boolean {
    const offered = this.site.sport ?? this.sport;
    return offered === 'all' || offered === sport;
  }
}
