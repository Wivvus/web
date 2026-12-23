import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Event } from '../../../models/event.model';
import { formatEventDate, formatEventTime } from '../../../utils/event-time';

@Component({
  selector: 'eventListView',
  standalone: true,
  imports: [CommonModule],
  templateUrl: "./eventListView.template.html",
  styleUrl: "./eventListView.style.less"
})
export class EventsListViewComponent {
    @Input() event: Event = new Event();

    constructor(private router: Router) {}

    onClick(): void {
        this.router.navigate(['/run', this.event.id]);
    }

    get formattedDate(): string {
        if (!this.event.start_time) return '';
        return formatEventDate(this.event);
    }

    get shortDescription(): string {
        if (!this.event.description) return '';
        const firstLine = this.event.description.split('\n')[0];
        const truncated = firstLine.length > 50 ? firstLine.slice(0, 50) : firstLine;
        const needsEllipsis = truncated.length < this.event.description.length;
        return needsEllipsis ? `${truncated}…` : truncated;
    }

    get formattedTime(): string {
        if (!this.event.start_time) return '';
        return formatEventTime(this.event);
    }
}
