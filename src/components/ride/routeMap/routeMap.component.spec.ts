import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import * as leaflet from 'leaflet';
import { RouteLines } from '../../../models/event.model';
import { LatLng } from '../../map/map.component';
import { RouteMapComponent } from './routeMap.component';

const L: typeof leaflet = (leaflet as any).default ?? leaflet;

describe('RouteMapComponent', () => {
  let fixture: ComponentFixture<RouteMapComponent>;
  let mapOptions: jasmine.Spy;
  const loop: RouteLines = [[[41, 2], [41.1, 2.1], [41, 2]]];

  const el = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);
  const map = () => (fixture.componentInstance as any).map as leaflet.Map | undefined;
  /** What is drawn, as the longitudes of each line. */
  const drawn = (): number[][] => {
    const found: number[][] = [];
    map()!.eachLayer(layer => {
      if (layer instanceof L.Polyline && layer.options.weight === 4) {
        found.push(...(layer.getLatLngs() as leaflet.LatLng[][]).map(line => line.map(point => point.lng)));
      }
    });
    return found;
  };

  async function show(route: RouteLines, meetingPoint?: LatLng): Promise<void> {
    fixture.componentRef.setInput('route', route);
    fixture.componentRef.setInput('label', 'Map of the route');
    fixture.componentRef.setInput('meetingPoint', meetingPoint);
    fixture.detectChanges();
    await import('leaflet');
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    // Loads no tiles.
    spyOn(L, 'tileLayer').and.returnValue(L.layerGroup() as any);
    mapOptions = spyOn(L, 'map').and.callThrough();
    fixture = TestBed.createComponent(RouteMapComponent);
    fixture.nativeElement.style.width = '600px';
  });

  it('draws the route, all in view, with its start and the meeting point told apart', async () => {
    await show(loop, { lat: 41, lng: 2 });
    expect(drawn()).toEqual([[2, 2.1, 2]]);
    expect(map()!.getBounds().contains(loop[0])).toBeTrue();
    expect(el('.route-start')!.textContent!.trim()).toBe('Start');
    expect(el('.leaflet-marker-icon[alt="Meeting point"]')).not.toBeNull();
    expect(el('.route-map-description')!.textContent).toContain('The route starts at the meeting point and finishes back where it starts.');
    expect(el('.route-map-description')!.textContent).toContain('The pin is the meeting point.');
  });

  it('has a text alternative', async () => {
    await show(loop);
    expect(el('[role=region]')!.getAttribute('aria-label')).toBe('Map of the route');
    expect(el('#' + el('[role=region]')!.getAttribute('aria-describedby'))!.textContent).toContain('finishes back where it starts');
    expect(fixture.nativeElement.textContent).not.toContain('meeting point');
  });

  it('does not let a distant meeting point shrink the route', async () => {
    await show(loop);
    const zoom = map()!.getZoom();
    await show(loop, { lat: -30, lng: 100 });
    expect(map()!.getZoom()).toBe(zoom);
  });

  it('draws a route across the 180° meridian in one piece, next to the meeting point', async () => {
    await show([[[-17, 179.9], [-17, -179.9]]], { lat: -17, lng: -179.95 });
    expect(drawn()[0].map(Math.round)).toEqual([180, 180]);
    expect(drawn()[0][1]).toBeCloseTo(180.1);
    const width = map()!.getBounds().getEast() - map()!.getBounds().getWest();
    expect(width).toBeLessThan(2);
    let pin = 0;
    map()!.eachLayer(layer => { if (layer instanceof L.Marker && layer.options.alt === 'Meeting point') pin = layer.getLatLng().lng; });
    expect(pin).toBeCloseTo(180.05);
  });

  it('copes with empty and one-point lines', async () => {
    await show([[], [[41, 2]]]);
    expect(el('.route-start')).not.toBeNull();
    expect(map()!.getZoom()).toBe(15);

    for (const empty of [[], [[]]]) {
      await show(empty);
      expect(el('.route-map')).toBeNull();
      expect(map()).toBeUndefined();
      expect(el('.route-map-description')!.textContent!.trim()).toBe("We can't draw this route.");
    }

    await show(loop);
    expect(drawn()).toEqual([[2, 2.1, 2]]);
  });

  it('shows the new route when it changes', async () => {
    await show(loop);
    await show([[[50, 10], [50.1, 10.1]]]);
    expect(drawn()).toEqual([[10, 10.1]]);
    expect(map()!.getBounds().contains([50, 10])).toBeTrue();
    expect(fixture.nativeElement.querySelectorAll('.route-start').length).toBe(1);
    expect(mapOptions).toHaveBeenCalledTimes(1);
  });

  for (const touch of [true, false]) {
    it(`lets people scroll past it ${touch ? 'on touch screens' : 'with a mouse'}`, async () => {
      spyOn(window, 'matchMedia').and.returnValue({ matches: touch } as MediaQueryList);
      await show(loop);
      expect(mapOptions.calls.mostRecent().args[1]).toEqual({ dragging: !touch, scrollWheelZoom: false });
      expect(fixture.nativeElement.textContent.includes('Use two fingers')).toBe(touch);
    });
  }

  it('does not create a map after leaving the page', async () => {
    fixture.componentRef.setInput('route', loop);
    fixture.componentRef.setInput('label', 'Map');
    fixture.detectChanges();
    fixture.destroy();
    await import('leaflet');
    await new Promise(resolve => setTimeout(resolve));
    expect(mapOptions).not.toHaveBeenCalled();
  });
});

describe('RouteMapComponent on the server', () => {
  it('only describes the route', () => {
    const map = spyOn(L, 'map');
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const fixture = TestBed.createComponent(RouteMapComponent);
    fixture.componentRef.setInput('route', [[[41, 2], [41.1, 2]]]);
    fixture.componentRef.setInput('label', 'Map');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('The route finishes about 11 km from its start.');
    expect(map).not.toHaveBeenCalled();
  });
});
