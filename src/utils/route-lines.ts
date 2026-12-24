import { RouteLines } from '../models/event.model';

type Point = [number, number];

/** How far apart two points can be and still count as the same place. */
const SAME_PLACE_KM = 0.2;

/**
 * Leaves out empty lines, and keeps the longitudes continuous where the route crosses the
 * 180° meridian, e.g. 179, 181 instead of 179, -179. Otherwise it is drawn across the world.
 */
export function continuousLines(lines: RouteLines): RouteLines {
  let previous: number | null = null;
  return lines.filter(line => line.length).map(line => line.map(([lat, lng]): Point => {
    previous = previous === null ? lng : nearestLng(lng, previous);
    return [lat, previous];
  }));
}

/** The same longitude, but on the copy of the world that is nearest to another one. */
export function nearestLng(lng: number, to: number): number {
  return lng + 360 * Math.round((to - lng) / 360);
}

/** Says in words what the map of a route shows. */
export function describeRoute(lines: RouteLines, meetingPoint?: { lat: number, lng: number }): string {
  const points = lines.flat();
  if (!points.length) return "We can't draw this route.";
  const start = points[0];
  const fromStart = distanceKm(start, points[points.length - 1]);
  const finish = points.length === 1 ? ''
    : fromStart < SAME_PLACE_KM ? 'finishes back where it starts' : `finishes ${formatDistance(fromStart)} from its start`;
  let beginning = '';
  if (meetingPoint) {
    const fromMeetingPoint = distanceKm(start, [meetingPoint.lat, meetingPoint.lng]);
    beginning = fromMeetingPoint < SAME_PLACE_KM ? 'starts at the meeting point' : `starts ${formatDistance(fromMeetingPoint)} from the meeting point`;
  }
  const parts = [beginning, finish].filter(Boolean);
  return parts.length ? `The route ${parts.join(' and ')}.` : 'Only the start of this route is known.';
}

function formatDistance(km: number): string {
  return km < 1 ? `about ${Math.round(km * 10) * 100} m` : `about ${km < 10 ? Math.round(km * 10) / 10 : Math.round(km)} km`;
}

/** In a straight line. */
function distanceKm([lat1, lng1]: Point, [lat2, lng2]: Point): number {
  const radians = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * radians / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin((lng2 - lng1) * radians / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}
