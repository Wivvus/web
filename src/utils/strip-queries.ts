/**
 * An address or path with parameters or a fragment, anywhere in a text. It ends
 * at < or >, except in the "<masked>" that PostHog puts in place of some values.
 */
const WITH_PARAMETERS = /((?:\bhttps?:\/\/|(?:^|[\s"'(=])\/)[^\s"'<>?#]*)[?#][^\s"<>]*(?:<masked>[^\s"<>]*)*/gi;

/** Copies a value without the parameters and fragments of the addresses in it, however deep they are. */
export function stripQueries<T>(value: T): T;
export function stripQueries(value: any): any {
  if (typeof value === 'string') return value.replace(WITH_PARAMETERS, '$1');
  if (Array.isArray(value)) return value.map(item => stripQueries(item));
  // Anything else, such as a date, stays as it is.
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [stripQueries(key), stripQueries(item)]));
}
