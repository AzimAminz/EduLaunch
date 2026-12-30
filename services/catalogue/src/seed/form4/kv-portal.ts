/**
 * Reads the Kolej Vokasional pages of SPSKT4, KPM's portal for entering Form 4 / 1 SVM: the courses, the states each is
 * offered in, the colleges in a state, and the conditions. Plain text parsing only; nothing here calls the network.
 */
const ENTITIES: Record<string, string> = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: "'", lsquo: "'", ndash: '-', mdash: '-' };
const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (whole, n: string) => ENTITIES[n.toLowerCase()] ?? whole);
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const options = (html: string) => [...html.matchAll(/<option\s+value="(\d+)"[^>]*>([^<]*)/g)].map((m) => ({ code: m[1]!, name: text(m[2]!) }));

/** Every course in the portal's list (2xxx: Program Sijil; 7xxx: Program Kemahiran). */
export function parseCourses(html: string): Array<{ code: string; name: string }> {
  const select = /<select name="aliran"[\s\S]*?<\/select>/.exec(html)?.[0] ?? '';
  return options(select);
}

/** The states a course is offered in (the portal's answer when a course is chosen). */
export const parseStates = (html: string) => options(html).map((o) => o.code);

export interface PortalCollege {
  name: string;
  state: string;
  address: string;
}

/** A search result: what the course is about, and the colleges that teach it in the chosen state. */
export function parseOffers(html: string): { description: string | null; colleges: PortalCollege[] } {
  const description = /Penerangan Kursus<\/td>[\s\S]*?<td align="justify"[^>]*>([\s\S]*?)<\/td>/.exec(html)?.[1];
  const colleges = [...html.matchAll(/<tr>\s*<td width="54"[\s\S]*?<\/tr>/g)].map((row) => {
    const cells = [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!);
    return { state: text(cells[1] ?? ''), name: text(cells[2] ?? ''), address: text((cells[3] ?? '').replace(/<br\s*\/?>/gi, ', ')).replace(/\s+,/g, ',') };
  });
  // Program Kemahiran has a dash or a dot where the description goes.
  const about = text(description ?? '');
  return { description: /\p{L}/u.test(about) ? about : null, colleges: colleges.filter((c) => c.name) };
}

/** The conditions as the page words them, from the first "SYARAT UMUM" to the end of the list, on one line. */
export function parseConditions(html: string): string {
  const all = text(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, ''));
  const from = all.indexOf('SYARAT UMUM');
  if (from < 0) return '';
  const end = all.indexOf('Sistem Permohonan Kemasukan', from);
  return all.slice(from, end < 0 ? undefined : end).replace(/\s+([.:,])/g, '$1').trim();
}
