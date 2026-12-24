import { Component, Input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouteLink } from '../../../utils/route-link';

/** Links to a route on another site. If possible, it also shows the site's map, but only when asked to. */
@Component({
  selector: 'route-link',
  standalone: true,
  templateUrl: './routeLink.template.html',
  styleUrl: './routeLink.style.less'
})
export class RouteLinkComponent {
  @Input({ required: true }) link!: RouteLink;
  /** Set while the map is shown. */
  embedUrl: SafeResourceUrl | null = null;

  constructor(private sanitizer: DomSanitizer) {}

  toggleMap(): void {
    // This address is safe to trust because it is ours, except for the digits of the route's ID.
    this.embedUrl = this.embedUrl ? null : this.sanitizer.bypassSecurityTrustResourceUrl(this.link.embed!.url);
  }
}
