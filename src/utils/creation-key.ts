/**
 * Returns a random key that identifies a form for creating an event, so that the
 * API creates the event only once. crypto.randomUUID isn't used because it only
 * works on secure origins.
 */
export function newCreationKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
