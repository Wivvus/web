import { Component, Input, OnInit, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { MetricsService } from '../../services/metrics/metrics.service';
import { Sport } from '../../models/event.model';
import { SSR_RESPONSE } from '../../tokens/ssr.tokens';

const COPY = {
  page: { tagline: 'Are you Wivvus?', name: 'File Not Found', message: 'We hit a dead-end looking for that page' },
  run: { tagline: 'Running Wivvus', name: 'Run Not Found', message: 'We ran into a dead-end looking for that run' },
  ride: { tagline: 'Riding Wivvus', name: 'Ride Not Found', message: 'We rode into a dead-end looking for that ride' },
  padel: { tagline: 'Playing Wivvus', name: 'Padel Event Not Found', message: 'We hit a dead-end looking for that padel event' },
};

@Component({
  selector: 'app-not-found',
  standalone: true,
  templateUrl: './notFound.template.html',
  styleUrl: './notFound.style.less'
})
export class NotFoundComponent implements OnInit {
  /** Set if the page would have shown an event. */
  @Input() sport?: Sport;
  private response = inject(SSR_RESPONSE, { optional: true });

  constructor(private router: Router, private metrics: MetricsService, private title: Title) {}

  get copy() {
    return COPY[this.sport ?? 'page'];
  }

  ngOnInit(): void {
    if (this.response) {
      this.response.status(404);
    }
    if (this.sport) this.title.setTitle(`${this.copy.name} | Wivvus`);
    this.metrics.notFoundHit(this.router.url);
  }

  goHome(): void {
    this.router.navigate(['/']);
  }
}
