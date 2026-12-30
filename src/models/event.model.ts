export interface EventOption {
  id: number;
  text: string;
}

/** The sports that this version of the website knows. The API may have more: see knownEvents. */
export const SPORTS = ['run', 'ride', 'padel'] as const;

export type Sport = typeof SPORTS[number];

/** What to call an event of the sport in a sentence. An s makes it plural. */
export const EVENT_NOUNS: Record<Sport, string> = { run: 'run', ride: 'ride', padel: 'padel event' };

/** What to call the sport's events in a choice between sports, such as the tabs. */
export const SPORT_CHOICES: Record<Sport, string> = { run: 'Runs', ride: 'Rides', padel: 'Padel' };

/** Which sports to list. */
export type SportFilter = Sport | 'all';

export type RideType = 'road' | 'gravel' | 'mtb' | 'social' | 'commute';

export const RIDE_TYPES: { value: RideType, label: string }[] = [
  { value: 'road', label: 'Road' },
  { value: 'gravel', label: 'Gravel' },
  { value: 'mtb', label: 'Mountain bike' },
  { value: 'social', label: 'Social' },
  { value: 'commute', label: 'Commute' },
];

/** The lines of a route, as [lat, lng] points. */
export type RouteLines = [number, number][][];

export interface RideDetails {
  avg_speed_kmh: number | null;
  all_speeds: boolean;
  ride_type: RideType | '';
  elevation_gain_m: number | null;
  route_url: string;
  /** From the uploaded GPX file. Set by the server; missing if there is no file. */
  route_polyline?: RouteLines;
}

export type PadelLevel = 'beginner' | 'intermediate' | 'advanced' | 'all';

export const PADEL_LEVELS: { value: PadelLevel, label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'all', label: 'All levels' },
];

/** The levels to choose from in the filter. The API also gives the events for all levels with each of them. */
export type PadelLevelFilter = Exclude<PadelLevel, 'all'>;

export const PADEL_LEVEL_FILTERS = PADEL_LEVELS.filter(
  (level): level is { value: PadelLevelFilter, label: string } => level.value !== 'all');

/** The API always gives every answer. Empty and null are for a form that isn't filled in yet. */
export interface PadelDetails {
  level: PadelLevel | '';
  duration_minutes: number | null;
  court_booked: boolean | null;
  /** Whether there is anything to pay towards the court. */
  court_payment: boolean | null;
  /** How much, in the organiser's words. Empty if they didn't say, or if there is nothing to pay. */
  court_cost: string;
}

/** What the API found in a GPX file. */
export interface GpxSummary {
  distance_km: number;
  /** 0 if the file has no elevations. */
  elevation_gain_m: number;
  polyline: RouteLines;
}

export interface EventFilters {
  minPace?: number;
  maxPace?: number;
  minSpeed?: number;
  maxSpeed?: number;
  rideType?: RideType;
  /** Missing for any level. */
  level?: PadelLevelFilter;
  minLength?: number;
  maxLength?: number;
  dateFrom?: string;
}

export interface Location {
  lat: number | null;
  long: number | null;
}

/** Approximate address of the event's pin. Unknown parts are empty. */
export interface EventAddress {
  street: string;
  postcode: string;
  city: string;
  region: string;
  country_code: string;
}

export class Event {
  constructor(
    public id: number = 0,
    public name: string = "",
    public description: string = "",
    public start_time: string = "",
    public distance_km: number | null = null,
    public pace_min_km: number | null = null,
    public all_paces: boolean = false,
    public location: Location = { lat: null, long: null },
    public creator_id: number = 0,
    public creator_name: string = "",
    public creator_avatar_url: string = "",
    public attendee_count: number = 0,
    public creator_rating: number | null = null,
    public options: EventOption[] = [],
    public timezone: string = "",
    /** Wall-clock start ("YYYY-MM-DDTHH:MM") in the event's timezone; sent on create/edit. */
    public start_time_local: string = "",
    /** Set by the server; ignored on create/edit. */
    public sport?: Sport,
    /** Rides only. Missing if the server failed to load the details. */
    public ride?: RideDetails,
    public address: EventAddress | null = null,
    /** How many people can join, including the organiser. Null, or missing from an older API, for no limit. */
    public max_attendees?: number | null,
    /** Padel only. Missing if the server failed to load the details. */
    public padel?: PadelDetails,
  ) { }
}

export interface RatingInfo {
  user_name: string;
  avatar_url: string;
  score: number;
  comment?: string;
}

export interface RatingInfoWithEvent extends RatingInfo {
  event_name: string;
  event_id: number;
}
