import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Event } from '../../../models/event.model';
import { eventStats } from '../../../utils/event-stats';
import { formatEventDate, formatEventTime } from '../../../utils/event-time';
import { SportIconComponent } from '../sportIcon/sportIcon.component';

@Component({
  selector: 'eventListView',
  standalone: true,
  imports: [CommonModule, SportIconComponent],
  templateUrl: "./eventListView.template.html",
  styleUrl: "./eventListView.style.less"
})
export class EventsListViewComponent {
    @Input() event: Event = new Event();

    constructor(private router: Router) {}

    onClick(): void {
        this.router.navigate([`/${this.event.sport ?? 'run'}`, this.event.id]);
    }

    get stats(): string[] {
        return eventStats(this.event);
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
