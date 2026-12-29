import { AdminUser } from '../models/admin-user.model';

const LOGINS = { password: 'a password', google: 'Google' };

/** How someone logs in, such as "a password and Google". */
export function formatLogins({ logins }: AdminUser): string {
  return logins.map(login => LOGINS[login]).join(' and ') || 'nothing';
}

export function formatJoined({ joined_at }: AdminUser): string {
  return new Date(joined_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
