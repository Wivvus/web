/** A user in the admin panel. */
export interface AdminUser {
  id: number;
  name: string;
  email: string;
  /** What the account can log in with. */
  logins: ('password' | 'google')[];
  joined_at: string;
}

/** A user with what deleting them affects. Deleted events don't count. */
export interface AdminUserDetails extends AdminUser {
  /** Whether it is the admin's own account, which can't be deleted in the panel. */
  own_account: boolean;
  /** How many events they organise, including past ones. */
  organising: number;
  organising_upcoming: number;
  /** Everyone else at each of those events. */
  organising_attendees: number;
  /** How many events of others they attend, including past ones. */
  attending: number;
  /** How many events of others they rated. */
  ratings_given: number;
}

export interface AdminUsersPage {
  users: AdminUser[];
  /** The number of users on all pages. */
  total: number;
  page: number;
  per_page: number;
}
