import { MalaysianStates } from '@edulaunch/contracts';
import { z } from 'zod';

type MalaysianState = (typeof MalaysianStates)[number];

/** What the portal said on one day: the yearly record the loader writes drafts from. */
export const KvSnapshot = z.object({
  /** The intake the portal is open for ("2027"). */
  session: z.string().regex(/^\d{4}$/),
  collectedAt: z.iso.datetime(),
  /** The conditions page, word for word on one line; the loader checks it still says what its rules were written from. */
  conditions: z.string().min(1),
  colleges: z
    .array(
      z.object({
        key: z.string(),
        name: z.string(),
        /** How the portal writes it; two lists spell a few colleges differently. */
        portalNames: z.array(z.string()).min(1),
        state: z.enum(MalaysianStates),
        address: z.string().nullable(),
        website: z.string().nullable(),
        /** Course codes. */
        courses: z.array(z.string()),
      }),
    )
    .min(1),
  courses: z.array(z.object({ code: z.string().regex(/^\d{4}$/), name: z.string(), description: z.string().nullable() })).min(1),
});
export type KvSnapshot = z.infer<typeof KvSnapshot>;

export const collegeKey = (name: string) => name.toUpperCase().replace('KOLEJ VOKASIONAL', '').replace(/[^A-Z0-9]/g, '');
/** The portal's short forms of some states. */
const SHORT_STATES: Record<string, MalaysianState> = { 'N. SEMBILAN': 'Negeri Sembilan', 'P. PINANG': 'Pulau Pinang', 'W.P KUALA LUMPUR': 'WP Kuala Lumpur', 'W.P LABUAN': 'WP Labuan', 'W.P PUTRAJAYA': 'WP Putrajaya' };
/** The portal's state as EduLaunch writes it. */
export function stateName(portal: string): MalaysianState {
  const state = SHORT_STATES[portal.toUpperCase()] ?? MalaysianStates.find((s) => s.toUpperCase() === portal.toUpperCase());
  if (!state) throw new Error(`Negeri tidak dikenali: ${portal}`);
  return state;
}
/** The conditions without their year, so the same wording in the next session counts as unchanged. */
export const wording = (conditions: string) => conditions.replace(/\b20\d\d\b/g, '####');

export interface KvChanges {
  newColleges: string[];
  goneColleges: string[];
  newOffers: string[];
  goneOffers: string[];
  renamedCourses: string[];
  changedDescriptions: string[];
  conditionsChanged: boolean;
}

/** What is different between two sessions, in words an admin can read. */
export function compareSnapshots(before: KvSnapshot, after: KvSnapshot): KvChanges {
  const nameIn = (s: KvSnapshot, code: string) => s.courses.find((c) => c.code === code)?.name ?? code;
  const missing = (from: KvSnapshot, to: KvSnapshot) => from.colleges.filter((c) => !to.colleges.some((x) => x.key === c.key)).map((c) => c.name);
  const offers = (from: KvSnapshot, to: KvSnapshot) =>
    from.colleges.flatMap((c) => {
      const same = to.colleges.find((x) => x.key === c.key);
      return c.courses.filter((code) => !same?.courses.includes(code)).map((code) => `${c.name}: ${nameIn(from, code)}`);
    });
  const both = after.courses.flatMap((a) => {
    const b = before.courses.find((x) => x.code === a.code);
    return b ? [{ a, b }] : [];
  });
  return {
    newColleges: missing(after, before),
    goneColleges: missing(before, after),
    newOffers: offers(after, before),
    goneOffers: offers(before, after),
    renamedCourses: both.filter(({ a, b }) => a.name !== b.name).map(({ a, b }) => `${b.name} → ${a.name}`),
    changedDescriptions: both.filter(({ a, b }) => a.description !== b.description).map(({ a }) => a.name),
    conditionsChanged: wording(before.conditions) !== wording(after.conditions),
  };
}

/** The changes as a short report in Malay. */
export function changesReport(before: KvSnapshot, after: KvSnapshot): string {
  const c = compareSnapshots(before, after);
  const part = (title: string, items: string[]) => (items.length ? [`${title}: ${items.length}`, ...items.map((x) => `  - ${x}`)] : []);
  const lines = [
    ...part('Kolej baharu', c.newColleges),
    ...part('Kolej tiada lagi dalam portal', c.goneColleges),
    ...part('Kursus baharu di kolej', c.newOffers),
    ...part('Kursus tiada lagi dalam portal', c.goneOffers),
    ...part('Nama kursus berubah', c.renamedCourses),
    ...part('Penerangan kursus berubah', c.changedDescriptions),
    ...(c.conditionsChanged ? ['Syarat kemasukan BERUBAH. Semak halaman syarat dan kemas kini kv-rules.ts sebelum memuatkan data.'] : []),
  ];
  return [`Perbandingan sesi ${before.session} dengan sesi ${after.session}`, ...(lines.length ? lines : ['Tiada perubahan.'])].join('\n');
}
