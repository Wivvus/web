import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteService } from '../../../services/site/site.service';

@Component({
  selector: 'create-event-button',
  standalone: true,
  imports: [RouterLink],
  templateUrl: "./createEventButton.template.html",
  styleUrl: "./createEventButton.style.less"
})
export class CreateEventButtonComponent {
  /** Set if only this sport can be created here. */
  readonly sport = inject(SiteService).sport;
}
