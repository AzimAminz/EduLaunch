// Reads the Kolej Vokasional courses of the current session from SPSKT4 (KPM) into the snapshot, and reports what changed.
// Writes a file only, never the database. Run: pnpm form4:collect (about July each year, when applications open).
import { readFile, writeFile } from 'node:fs/promises';
import { parseConditions, parseCourses, parseOffers, parseStates, type PortalCollege } from './kv-portal.js';
import { KvSnapshot, changesReport, collegeKey, stateName } from './kv-snapshot.js';
import { titled } from './kv-courses.js';
import { KV_CONDITIONS_URL, KV_COURSES_URL, KV_SNAPSHOT } from './sources.js';

const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; catalogue-check)' };
const ATTEMPTS = 3;
const AT_ONCE = 3;

async function page(url: string, body?: Record<string, string>): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(40_000), ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) });
      if (!res.ok) throw new Error(`${res.status}`);
      return await res.text();
    } catch (err) {
      if (attempt >= ATTEMPTS) throw new Error(`${url} tidak dapat dibaca (${String(err)})`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

/** Runs the jobs a few at a time, so the portal is not flooded. */
async function each<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += AT_ONCE) out.push(...(await Promise.all(items.slice(i, i + AT_ONCE).map(run))));
  return out;
}

const before = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));
const conditions = parseConditions(await page(KV_CONDITIONS_URL));
// "Tingkatan 3 pada tahun 2026" is the intake of 2027.
const year = Number(/Tingkatan 3 pada tahun (20\d\d)/.exec(conditions)?.[1]);
const courses = parseCourses(await page(KV_COURSES_URL));
if (!year || !courses.length) throw new Error('Halaman SPSKT4 tidak seperti dijangka; tiada fail ditulis.');

const pairs = (
  await each(courses, async (c) => {
    const states = parseStates(await page(`${new URL('ajax_negeri.cfm', KV_COURSES_URL)}?kod_aliran_kv=${c.code}&selectedNegeri=`));
    return states.map((state) => ({ code: c.code, state }));
  })
).flat();
const results = await each(pairs, async ({ code, state }) => {
  const found = parseOffers(await page(KV_COURSES_URL, { program: code.startsWith('7') ? 'K' : 'R', aliran: code, negeri: state, selectedNegeri: state, cari: 'CARI' }));
  // A listed state always has a college; an empty answer is a page that failed, not a course that ended.
  if (!found.colleges.length) throw new Error(`Tiada kolej dibaca bagi kursus ${code}, negeri ${state}; tiada fail ditulis.`);
  return { code, ...found };
});

const colleges = new Map<string, KvSnapshot['colleges'][number]>();
const place = (c: PortalCollege): KvSnapshot['colleges'][number] => {
  const id = collegeKey(c.name);
  const known = before.colleges.find((x) => x.portalNames.some((n) => collegeKey(n) === id));
  const key = known?.key ?? `kv-${c.name.toLowerCase().replace('kolej vokasional', '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  const entry: KvSnapshot['colleges'][number] = colleges.get(key) ?? { ...(known ?? { key, name: titled(c.name), website: null, state: stateName(c.state), portalNames: [] }), portalNames: [], address: c.address, courses: [] };
  if (!entry.portalNames.includes(c.name)) entry.portalNames.push(c.name);
  colleges.set(key, entry);
  return entry;
};
for (const r of results) for (const c of r.colleges) place(c).courses.push(r.code);

const after = KvSnapshot.parse({
  session: String(year + 1),
  collectedAt: new Date().toISOString(),
  conditions,
  colleges: [...colleges.values()].map((c) => ({ ...c, courses: [...new Set(c.courses)].sort() })).sort((a, b) => a.key.localeCompare(b.key)),
  courses: courses.map((c) => ({ ...c, description: results.find((r) => r.code === c.code && r.description)?.description ?? null })).sort((a, b) => a.code.localeCompare(b.code)),
});
await writeFile(KV_SNAPSHOT, `${JSON.stringify(after, null, 1)}\n`);
console.log(changesReport(before, after));
console.log(`\nDisimpan: ${after.colleges.length} kolej, ${after.colleges.reduce((n, c) => n + c.courses.length, 0)} tawaran kursus. Semak perubahan fail dalam git, kemudian: pnpm form4:check`);
