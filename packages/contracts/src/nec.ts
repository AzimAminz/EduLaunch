/**
 * National Education Code (NEC, Malaysia's ISCED-F 2013): four digits, read as a hierarchy. 06 is the broad field
 * (ICT), 061 the narrow field, 0613 the detailed one (Computer Science). Codes ending in 0 are "not further defined"
 * and stand for their whole group: 0610 for every 061x code, 0600 for every 06xx code.
 */
export const NEC_CODE = /^\d{4}$/;

/** The prefix a listed code covers: 0613 → "0613", 0610 → "061", 0600 → "06". */
export function necGroupOf(code: string): string {
  if (code.endsWith('00')) return code.slice(0, 2);
  if (code.endsWith('0')) return code.slice(0, 3);
  return code;
}

/** True when a programme or diploma with code `actual` falls under any of the `listed` codes. */
export function necMatches(listed: readonly string[], actual: string): boolean {
  return listed.some((code) => actual.startsWith(necGroupOf(code)));
}
