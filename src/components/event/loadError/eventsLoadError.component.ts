import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Says that events couldn't be loaded, with a button to try again. */
@Component({
  selector: 'events-load-error',
  standalone: true,
  templateUrl: './eventsLoadError.template.html',
  styleUrl: './eventsLoadError.style.less'
})
export class EventsLoadErrorComponent {
  @Input() loading = false;
  @Output() retry = new EventEmitter<void>();
}
