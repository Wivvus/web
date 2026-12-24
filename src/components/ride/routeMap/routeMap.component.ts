import { Component, ElementRef, Input, OnChanges, OnDestroy, PLATFORM_ID, ViewChild, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouteLines } from '../../../models/event.model';
import { continuousLines, describeRoute, nearestLng } from '../../../utils/route-lines';
import { LatLng, PIN_ICON } from '../../map/map.component';

/** Draws a route on a map of its own, and describes it in words. */
@Component({
  selector: 'route-map',
  standalone: true,
  host: { ngSkipHydration: 'true' },
  templateUrl: './routeMap.template.html',
  styleUrl: './routeMap.style.less'
})
export class RouteMapComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) route!: RouteLines;
  /** What the map shows, for screen readers. */
  @Input({ required: true }) label!: string;
  @Input() meetingPoint?: LatLng;

  lines: RouteLines = [];
  description = '';
  /** On touch screens one finger scrolls the page, so that the map doesn't get in the way. */
  touch = false;
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private element?: HTMLElement;
  private L?: any;
  private map?: any;
  private layers?: any;

  /** Called when the element appears or disappears, as routes without points have no map. */
  @ViewChild('mapEl') set mapEl(mapEl: ElementRef<HTMLElement> | undefined) {
    this.removeMap();
    this.element = mapEl?.nativeElement;
    if (this.element && this.isBrowser) this.createMap(this.element);
  }

  ngOnChanges(): void {
    this.lines = continuousLines(this.route);
    this.description = describeRoute(this.lines, this.meetingPoint);
    if (this.map && this.lines.length) this.draw();
  }

  ngOnDestroy(): void {
    this.removeMap();
  }

  private createMap(element: HTMLElement): void {
    import('leaflet').then(mod => {
      if (this.element !== element) return;
      const L = this.L = (mod as any).default ?? mod;
      this.touch = matchMedia('(pointer: coarse)').matches;
      this.map = L.map(element, { dragging: !this.touch, scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(this.map);
      this.layers = L.layerGroup().addTo(this.map);
      this.draw();
    });
  }

  private removeMap(): void {
    this.map?.remove();
    this.map = undefined;
    this.element = undefined;
  }

  private draw(): void {
    const L = this.L;
    const start = this.lines[0][0];
    const bounds = L.latLngBounds(this.lines.flat());
    this.layers.clearLayers();

    if (this.meetingPoint) {
      const { lat, lng } = this.meetingPoint;
      const pin = [lat, nearestLng(lng, start[1])];
      L.marker(pin, { icon: L.icon(PIN_ICON), keyboard: false, alt: 'Meeting point', title: 'Meeting point' }).addTo(this.layers);
      // A pin that is far away would make the route too small.
      if (bounds.pad(0.5).contains(pin)) bounds.extend(pin);
    }
    for (const [weight, color] of [[8, 'var(--white)'], [4, 'var(--black)']]) {
      L.polyline(this.lines, { weight, color, opacity: 1, interactive: false }).addTo(this.layers);
    }
    L.marker(start, { icon: this.startIcon(), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(this.layers);
    // Leaves room for the pin above, and the "Start" label and attribution below.
    this.map.fitBounds(bounds, { paddingTopLeft: [30, 50], paddingBottomRight: [30, 48], maxZoom: 15, animate: false });
  }

  /** Centred on the start with its label below, so that a pin in the same place stays visible. */
  private startIcon(): any {
    return this.L.divIcon({
      className: 'route-start',
      html: `
        <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true" style="display:block;margin:0 auto">
          <circle cx="11" cy="11" r="9" style="fill:var(--yellow);stroke:var(--black);stroke-width:3"/>
          <path d="M8.5 7v8l6-4z" style="fill:var(--black)"/>
        </svg>
        <span style="display:block;margin-top:2px;background:var(--black);color:var(--white);border-radius:var(--radius-sm);font:700 12px/18px var(--font);text-align:center">Start</span>`,
      iconSize: [40, 42],
      iconAnchor: [20, 11]
    });
  }
}
