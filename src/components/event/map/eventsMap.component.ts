import { Component, Input, AfterViewInit, OnChanges, OnDestroy, ViewChild, ElementRef, NgZone, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Event, EventFilters, Sport, SportFilter } from '../../../models/event.model';
import { ApiService } from '../../../services/api/api.service';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { LocationService } from '../../../services/location/location.service';
import { formatEventDate } from '../../../utils/event-time';
import { attendance } from '../../../utils/event-limit';
import { eventStats } from '../../../utils/event-stats';
import { eventsOfSport } from '../../../utils/sport-filter';
import { escapeHtml } from '../../../utils/escape-html';
import { EventsLoadErrorComponent } from '../loadError/eventsLoadError.component';
import { SPORT_ICONS } from '../sportIcon/sportIcon.component';

const ROUND_PIN = 'M17 1.5C8.4 1.5 1.5 8.3 1.5 16.8 1.5 28 17 42.5 17 42.5S32.5 28 32.5 16.8C32.5 8.3 25.6 1.5 17 1.5z';
const SQUARE_PIN = 'M6 2h22a4 4 0 0 1 4 4v21a4 4 0 0 1-4 4h-4.5L17 42l-6.5-11H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z';

/** Besides the picture, each pin differs in shade or outline, as white and yellow look alike without colour. */
const PINS: Record<Sport, { outline: string, fill: string, ink: string, edge: number }> = {
  run: { outline: ROUND_PIN, fill: 'var(--black)', ink: 'var(--white)', edge: 2 },
  ride: { outline: ROUND_PIN, fill: 'var(--yellow)', ink: 'var(--black)', edge: 2 },
  padel: { outline: SQUARE_PIN, fill: 'var(--white)', ink: 'var(--black)', edge: 3 },
};

@Component({
  selector: 'events-map',
  standalone: true,
  imports: [EventsLoadErrorComponent],
  host: { ngSkipHydration: 'true' },
  template: `
    <div #mapEl style="width:100%;height:100%;display:block;"></div>
    @if (loadFailed) {
      <events-load-error class="map-error" [loading]="loading" (retry)="fetchAndRender()"></events-load-error>
    }
  `,
  styles: [`
    :host { display: block; position: relative; width: 100%; height: 100%; }
    .map-error { position: absolute; bottom: 2rem; left: 1rem; right: 1rem; max-width: 320px; margin: 0 auto; z-index: 1000; }
  `]
})
export class EventsMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() filters: EventFilters = {};
  @Input() sport: SportFilter = 'all';
  @ViewChild('mapEl') mapEl!: ElementRef;

  loading = false;
  loadFailed = false;
  private platformId = inject(PLATFORM_ID);
  private map?: any;
  private markers = new Map<number, any>();
  private watchId?: number;
  private L?: any;
  private events: Event[] = [];
  /** The filters that the events shown were loaded with, as JSON. */
  private eventsFilters = '';
  private request?: Subscription;

  constructor(private ngZone: NgZone, private apiService: ApiService, private router: Router, private location: LocationService) {}

  ngOnChanges(): void {
    if (this.map) {
      // Don't leave another sport's markers up while loading, or if that fails.
      this.renderMarkers(eventsOfSport(this.events, this.sport));
      this.fetchAndRender();
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    import('leaflet').then(mod => {
      const L = (mod as any).default ?? mod;
      this.L = L;

      setTimeout(() => {
        this.map = L.map(this.mapEl.nativeElement, { zoom: 12, center: [20, 0] });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19
        }).addTo(this.map);

        this.map.on('moveend', () => this.ngZone.run(() => this.fetchAndRender()));
        this.map.on('zoomend', () => this.ngZone.run(() => this.fetchAndRender()));

        this.centerOnUserLocation();
      });
    });
  }

  fetchAndRender(): void {
    if (!this.map) return;
    const b = this.map.getBounds();
    const bbox = {
      latMin: b.getSouth(),
      latMax: b.getNorth(),
      lngMin: b.getWest(),
      lngMax: b.getEast()
    };
    // A slow answer for a previous tab or area must not replace a newer one.
    this.request?.unsubscribe();
    this.loading = true;
    const filters = JSON.stringify(this.filters);
    this.request = this.apiService.getEvents(bbox, this.filters, this.sport).subscribe({
      next: (events) => {
        this.loading = false;
        this.loadFailed = false;
        this.eventsFilters = filters;
        this.renderMarkers(events);
      },
      error: () => {
        this.loading = false;
        this.loadFailed = true;
        // After a pan the markers are still right, but they may not match new filters.
        if (filters !== this.eventsFilters) this.renderMarkers([]);
      }
    });
  }

  private renderMarkers(events: Event[]): void {
    // Opening a popup can pan the map, which refetches. Markers still in the
    // results are kept, because removing one closes its popup.
    this.events = events;
    const previous = this.markers;
    this.markers = new Map();

    for (const event of events) {
      const { lat, long: lng } = event.location;
      if (!lat || !lng) continue;

      const date = event.start_time
        ? formatEventDate(event)
        : '';
      const dateAndCount = [date, attendance(event)].filter(Boolean).join(' · ');
      const sport = event.sport ?? 'run';
      const chips = eventStats(event).map(t => `<span style="font-size:0.75rem;font-weight:600;color:#1a1a1a;background:#eeeeee;border-radius:999px;padding:0.15rem 0.55rem;">${escapeHtml(t)}</span>`).join(' ');

      // Leaflet renders this string as HTML, so every value in it is escaped.
      const popup = `
          <strong style="font-size:0.95rem;">${escapeHtml(event.name)}</strong><br>
          <span style="color:#666;font-size:0.82rem;">${escapeHtml(dateAndCount)}</span>
          ${chips ? `<br><div style="margin-top:0.35rem;display:flex;gap:0.3rem;flex-wrap:wrap;">${chips}</div>` : ''}
          <br>
          <a href="/${escapeHtml(sport)}/${escapeHtml(event.id)}" style="color:#1a1a1a;font-weight:600;font-size:0.85rem;">View event →</a>
        `;

      let marker = previous.get(event.id);
      if (marker) {
        previous.delete(event.id);
        // Both setters can pan the map back to an open popup, so only call them on a real change.
        if (!marker.getLatLng().equals([lat, lng])) marker.setLatLng([lat, lng]);
        if (marker.getPopup().getContent() !== popup) marker.setPopupContent(popup);
      } else {
        marker = this.L.marker([lat, lng], { icon: this.createIcon(sport) })
          .addTo(this.map!)
          .bindPopup(popup);
      }
      marker.getElement().setAttribute('aria-label', `${SPORT_ICONS[sport].label}: ${event.name}`);
      this.markers.set(event.id, marker);
    }

    previous.forEach(m => m.remove());
  }

  /** The HTML must not include any event text. */
  private createIcon(sport: Sport): any {
    const { outline, fill, ink, edge } = PINS[sport];
    return this.L.divIcon({
      className: `event-marker event-marker-${sport}`,
      html: `
        <svg viewBox="0 0 34 44" width="34" height="44" aria-hidden="true">
          <path d="${outline}" style="fill:${fill};stroke:${ink};stroke-width:${edge};stroke-linejoin:round"/>
          <path d="${SPORT_ICONS[sport].path}" transform="translate(6 5.5) scale(0.92)" style="fill:${ink}"/>
        </svg>`,
      iconSize: [34, 44],
      iconAnchor: [17, 43],
      popupAnchor: [0, -38]
    });
  }

  private centerOnUserLocation(): void {
    const cached = this.location.coords;
    if (cached) {
      this.map?.setView([cached.lat, cached.lng], 13);
      this.fetchAndRender();
    }

    this.watchId = this.location.watch(
      (coords, accuracy) => {
        this.ngZone.run(() => {
          const zoom = accuracy <= 100 ? 15 : accuracy <= 1000 ? 13 : accuracy <= 5000 ? 11 : 9;
          this.map?.setView([coords.lat, coords.lng], zoom);
          if (accuracy <= 500 && this.watchId !== undefined) {
            this.location.clearWatch(this.watchId);
            this.watchId = undefined;
          }
        });
      },
      () => { if (!cached) this.fetchAndRender(); }
    );
  }

  ngOnDestroy(): void {
    if (this.watchId !== undefined) {
      this.location.clearWatch(this.watchId);
    }
    this.request?.unsubscribe();
    this.map?.remove();
  }
}
