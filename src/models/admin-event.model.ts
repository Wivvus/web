import { Sport, SportFilter } from './event.model';

/** An event in the admin panel's list. */
export interface AdminEvent {
  id: number;
  sport: Sport;
  name: string;
  start_time: string;
  timezone: string;
  creator_id: number;
  /** Empty if the organiser's account is gone. */
  creator_name: string;
  attendee_count: number;
  rating_count: number;
  /** Whether it has an uploaded GPX file. */
  has_route: boolean;
}

export interface AdminEventsPage {
  events: AdminEvent[];
  /** The number of events on all pages. */
  total: number;
  page: number;
  per_page: number;
}

export interface AdminEventFilters {
  /** Part of the name of the event or its organiser. */
  search: string;
  sport: SportFilter;
  /** The first and last day ("YYYY-MM-DD"), or empty. */
  from: string;
  to: string;
  page: number;
}
