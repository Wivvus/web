import { Component, Input } from '@angular/core';

/** One labelled value in the summary at the top of a detail page. */
@Component({
  selector: 'event-stat',
  standalone: true,
  templateUrl: './eventStat.template.html',
  styleUrl: './eventStat.style.less'
})
export class EventStatComponent {
  @Input({ required: true }) label!: string;
}
