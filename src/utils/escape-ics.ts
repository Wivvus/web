/** Escapes a value for a text property in an .ics file, so that it can't end the property or add others. */
export function escapeIcs(value: string): string {
  return value
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\r\n|[\r\n]/g, '\\n');
}
