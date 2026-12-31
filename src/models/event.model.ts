/** A way to join an event, which always has at least one. */
export interface SignUpOption {
  /** Null if it has no text, or if a form just added it. */
  id: number | null;
  /** Only empty if there is no other option. */
  text: string;
  /** How many people can choose it, including the organiser if they do. Null for no limit. */
  max_attendees: number | null;
  /** Padel only, and always null for other sports. Null if there is nothing to pay or, while no court is booked, if the price isn't known. */
  price_per_player: number | null;
  attendee_count: number;
}

/** The single way to join of an event without choices. */
export function plainOption(): SignUpOption {
  return { id: null, text: '', max_attendees: null, price_per_player: null, attendee_count: 0 };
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

/** The currencies that a price can be in, starting with the usual one. */
export const CURRENCIES = [
  { value: 'EUR', label: 'Euros (€)' },
  { value: 'GBP', label: 'Pounds (£)' },
  { value: 'USD', label: 'US dollars ($)' },
  { value: 'CHF', label: 'Swiss francs (CHF)' },
  { value: 'SEK', label: 'Swedish kronor (SEK)' },
  { value: 'NOK', label: 'Norwegian kroner (NOK)' },
  { value: 'DKK', label: 'Danish kroner (DKK)' },
  { value: 'PLN', label: 'Polish zloty (PLN)' },
  { value: 'MAD', label: 'Moroccan dirhams (MAD)' },
];

/** The API always says whether all levels are welcome, the length and whether a court is booked. Null for those is for a form that isn't filled in yet. */
export interface PadelDetails {
  all_levels: boolean | null;
  /** From 1.0 to 7.0. Null if all levels are welcome. */
  level_min: number | null;
  level_max: number | null;
  duration_minutes: number | null;
  court_booked: boolean | null;
  /** Where the court is, and which one, in the organiser's words. Empty if none is booked; the name is optional. */
  court_venue: string;
  court_name: string;
  /** Of the prices of the sign-up options. Empty if none has a price. */
  currency: string;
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
  /** Someone's own padel level, for the events that welcome it. Missing for any level. */
  level?: number;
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
    public sign_up_options: SignUpOption[] = [plainOption()],
    public timezone: string = "",
    /** Wall-clock start ("YYYY-MM-DDTHH:MM") in the event's timezone; sent on create/edit. */
    public start_time_local: string = "",
    /** Set by the server; ignored on create/edit. */
    public sport?: Sport,
    /** Rides only. Missing if the server failed to load the details. */
    public ride?: RideDetails,
    public address: EventAddress | null = null,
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
