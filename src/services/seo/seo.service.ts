import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Event } from '../../models/event.model';
import { environment } from '../../environments/environment.development';
import { formatPadelLength, formatPadelLevel, formatRideType, formatSpeed } from '../../utils/event-stats';
import { eventEndTime, formatEventDate } from '../../utils/event-time';
import { SiteSport } from '../../utils/sites';

export function homeTitle(sport: SiteSport | null): string {
  return sport ? `${sport === 'run' ? 'Runs' : 'Rides'} | Wivvus` : 'Wivvus';
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private doc = inject(DOCUMENT);
  constructor(private meta: Meta, private title: Title) {}

  setEvent(event: Event): void {
    const url = `${environment.appUrl}/${event.sport ?? 'run'}/${event.id}`;
    const description = this.buildEventDescription(event);
    const pageTitle = `${event.name} | Wivvus`;
    const image = this.buildStaticMapUrl(event);

    this.title.setTitle(pageTitle);
    this.setTags({ title: event.name, description, url, image });
    this.setStructuredData(event, url);
  }

  removeStructuredData(): void {
    this.doc.head.querySelector('script[type="application/ld+json"]')?.remove();
  }

  /** For the home page, which has the same address for search engines on every site. */
  setDefault(sport: SiteSport | null = null): void {
    const events = sport ? `${sport}s` : 'runs, rides and padel events';
    const title = homeTitle(sport);
    this.title.setTitle(title);
    this.setTags({ title, description: `Find and join local ${events} near you.`, url: environment.appUrl });
  }

  setPage(title: string, description: string, path: string): void {
    this.title.setTitle(`${title} | Wivvus`);
    this.setTags({ title, description, url: `${environment.appUrl}${path}` });
  }

  // Search engines need an address to show an event, so nothing is added without one.
  private setStructuredData(event: Event, url: string): void {
    this.removeStructuredData();
    const address = event.address;
    if (!address?.city) return;
    const data = {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: event.name,
      startDate: event.start_time, // already has the event's own UTC offset
      endDate: eventEndTime(event, event.padel?.duration_minutes) || undefined, // only padel events say how long they are
      description: event.description || undefined,
      url,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          streetAddress: address.street || undefined,
          postalCode: address.postcode || undefined,
          addressLocality: address.city,
          addressRegion: address.region || undefined,
          addressCountry: address.country_code || undefined,
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: event.location.lat,
          longitude: event.location.long,
        },
      },
    };
    const script = this.doc.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    // Names and descriptions are written by users: without "<" they can't close the element.
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    this.doc.head.appendChild(script);
  }

  private buildStaticMapUrl(event: Event): string | undefined {
    const lat = event.location?.lat;
    const lng = event.location?.long;
    if (!lat || !lng) return undefined;
    return `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=600x315&markers=${lat},${lng},red-pushpin`;
  }

  private buildEventDescription(event: Event): string {
    const parts: string[] = [];
    if (event.start_time) {
      parts.push(formatEventDate(event, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, 'en-GB'));
    }
    if (event.distance_km) parts.push(`${event.distance_km} km`);
    if (event.sport === 'ride') {
      const type = formatRideType(event);
      parts.push(...[formatSpeed(event).toLowerCase(), type && `${type} ride`].filter(Boolean));
    } else if (event.sport === 'padel') {
      const level = formatPadelLevel(event).toLowerCase();
      parts.push(...[level && `${level} ${event.padel?.level === 'all' ? 'welcome' : 'level'}`, formatPadelLength(event)].filter(Boolean));
    } else if (event.all_paces) parts.push('all paces welcome');
    else if (event.pace_min_km) parts.push(`${event.pace_min_km} min/km`);
    if (event.description) parts.push(event.description);
    return parts.slice(0, event.sport === 'ride' || event.sport === 'padel' ? 4 : 3).join(' · ');
  }

  private setCanonical(url: string): void {
    let link: HTMLLinkElement = this.doc.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.doc.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  private setTags(tags: { title: string; description: string; url: string; image?: string }): void {
    const { title, description, url, image } = tags;
    this.setCanonical(url);
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:site_name', content: 'Wivvus' });
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    if (image) {
      this.meta.updateTag({ property: 'og:image', content: image });
      this.meta.updateTag({ name: 'twitter:image', content: image });
    } else {
      this.meta.removeTag('property="og:image"');
      this.meta.removeTag('name="twitter:image"');
    }
  }
}
