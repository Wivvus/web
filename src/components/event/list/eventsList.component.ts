import { Component, OnInit, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import { ApiService } from '../../../services/api/api.service';
import { EventsListViewComponent } from "../listView/eventListView.component";
import { Event, EventFilters, SPORTS, SPORT_CHOICES, SportFilter } from '../../../models/event.model';
import { CreateEventButtonComponent } from '../createButton/createEventButton.component';
import { EventsMapComponent } from '../map/eventsMap.component';
import { EventsLoadErrorComponent } from '../loadError/eventsLoadError.component';
import { EventFiltersComponent } from '../filters/eventFilters.component';
import { SportIconComponent } from '../sportIcon/sportIcon.component';
import { HeaderComponent } from '../../header/header.component';
import { MetricsService } from '../../../services/metrics/metrics.service';
import { SeoService } from '../../../services/seo/seo.service';
import { SiteService } from '../../../services/site/site.service';
import { environment } from '../../../environments/environment.development';
import { eventsOfSport, filtersForSport, parseSportFilter } from '../../../utils/sport-filter';

@Component({
  selector: 'eventsList',
  standalone: true,
  imports: [CommonModule, RouterLink, SportIconComponent, EventsListViewComponent, CreateEventButtonComponent, EventsMapComponent, EventsLoadErrorComponent, EventFiltersComponent, HeaderComponent],
  templateUrl: "./eventsList.template.html",
  styleUrl: "./eventsList.style.less"
})
export class EventsListComponent implements OnInit {
    events: Event[] = [];
    view: 'list' | 'map' = 'list';
    /** The selected tab. The URL or the site decides it; everything else on the page follows. */
    sport: SportFilter = 'all';
    /** Every value chosen, including those that only apply to another tab. */
    filters: EventFilters = {};
    /** The values that apply to the selected tab. */
    activeFilters: EventFilters = {};
    loading = false;
    loadFailed = false;
    flashMessage: string | null = null;
    readonly sports = SPORTS;
    readonly sportNames = SPORT_CHOICES;
    readonly site = inject(SiteService);
    readonly mainSite = { url: environment.appUrl, name: new URL(environment.appUrl).hostname };
    private platformId = inject(PLATFORM_ID);
    private request?: Subscription;

  constructor(private apiService: ApiService, private router: Router, private route: ActivatedRoute, private metrics: MetricsService, private seo: SeoService) {}

    ngOnInit(): void {
        this.seo.setDefault(this.site.sport);
        const nav = this.router.getCurrentNavigation();
        const historyMessage = isPlatformBrowser(this.platformId) ? history.state?.message : null;
        this.flashMessage = nav?.extras?.state?.['message'] ?? historyMessage ?? null;
        if (this.flashMessage) {
          setTimeout(() => this.flashMessage = null, 5000);
        }
        this.route.queryParamMap.pipe(
            map(params => this.site.sport ?? parseSportFilter(params.get('sport'))),
            distinctUntilChanged()
        ).subscribe(sport => {
            this.sport = sport;
            // Don't leave another sport's events up while loading, or if that fails.
            this.events = eventsOfSport(this.events, sport);
            this.fetchEvents();
        });
    }

    onFiltersChange(filters: EventFilters): void {
        this.filters = filters;
        this.fetchEvents();
        this.metrics.filterUsed(this.activeFilters, this.sport);
    }

  switchView(view: 'list' | 'map'): void {
    if (this.view !== view) {
      this.view = view;
      this.metrics.viewSwitched(view);
    }
  }

  get emptyMessage(): string {
    const events = { all: 'events', run: 'runs', ride: 'rides', padel: 'padel events' }[this.sport];
    return Object.keys(this.activeFilters).length > 0
      ? `No ${events} match your filters.`
      : `No ${events} yet. Be the first to create one!`;
  }

  fetchEvents(): void {
        this.activeFilters = filtersForSport(this.filters, this.sport);
        this.loading = true;
        // A slow answer for a previous tab must not replace a newer one.
        this.request?.unsubscribe();
        this.request = this.apiService.getEvents(undefined, this.activeFilters, this.sport).subscribe({
            next: (events) => { this.events = events; this.loading = false; this.loadFailed = false; },
            // Events from before don't match what was asked for, so don't show them as if they did.
            error: () => { this.events = []; this.loading = false; this.loadFailed = true; }
        });
    }
}
