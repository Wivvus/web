import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import * as leaflet from 'leaflet';
import { EventsMapComponent } from './eventsMap.component';
import { ApiService } from '../../../services/api/api.service';
import { Event } from '../../../models/event.model';

describe('EventsMapComponent', () => {
  const L = (leaflet as any).default ?? leaflet;
  let component: any;
  let results: Event[];
  let container: HTMLElement;

  const run = (id: number, attendee_count = 0): Event =>
    Object.assign(new Event(), { id, name: `Run ${id}`, attendee_count, location: { lat: 51.5, long: -0.1 } });

  const refreshWith = (...events: Event[]) => {
    results = events;
    component.ngOnChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EventsMapComponent],
      providers: [{ provide: ApiService, useValue: { getEvents: () => of(results) } }],
    });
    // The view is never initialised, so the test loads no tiles and needs no geolocation.
    component = TestBed.createComponent(EventsMapComponent).componentInstance;
    container = document.createElement('div');
    container.style.cssText = 'width:400px;height:400px';
    document.body.appendChild(container);
    component.L = L;
    component.defaultIcon = L.divIcon();
    component.map = L.map(container, { center: [51.5, -0.1], zoom: 12, fadeAnimation: false });
    refreshWith(run(1, 3), run(2));
    component.markers.get(1).openPopup();
  });

  afterEach(() => {
    component.map.remove();
    component.map = undefined;
    container.remove();
  });

  const popupText = () => container.querySelector('.leaflet-popup')?.textContent;

  it('keeps the popup open and up to date when the event is still in the results', () => {
    refreshWith(run(2), run(1, 4));
    expect(popupText()).toContain('4 attending');
  });

  it('does not reopen a popup the user closed', () => {
    component.map.closePopup();
    refreshWith(run(1, 3), run(2));
    expect(popupText()).toBeUndefined();
  });

  it('removes the marker and its popup when the event leaves the results', () => {
    refreshWith(run(2));
    expect(popupText()).toBeUndefined();
    expect(container.querySelectorAll('.leaflet-marker-icon').length).toBe(1);
  });

  it('shows event text containing markup as plain text', () => {
    const name = '<em class="x">Hill</em> reps';
    refreshWith({ ...run(1), name });
    expect(container.querySelector('.leaflet-popup strong')?.textContent).toBe(name);
    expect(container.querySelector('.leaflet-popup em')).toBeNull();
    expect(container.querySelector('.leaflet-popup a[href="/run/1"]')?.textContent).toBe('View event →');
  });

  it('shows ampersands and quotes in event names as typed', () => {
    const name = `Tom & Jo's "Easy" 5k &amp; coffee`;
    refreshWith({ ...run(1), name });
    expect(container.querySelector('.leaflet-popup strong')?.textContent).toBe(name);
  });
});
