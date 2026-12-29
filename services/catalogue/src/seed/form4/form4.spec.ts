import { MalaysianStates } from '@edulaunch/contracts';
import { readFile } from 'node:fs/promises';
import { Program } from '../../modules/programmes/domain/program.js';
import { buildForm4Plan } from './build-plan.js';
import { courseName, fieldsOf, nossCodes, titled } from './kv-courses.js';
import { parseConditions, parseCourses, parseOffers, parseStates } from './kv-portal.js';
import { conditionsKnown, kvRules } from './kv-rules.js';
import { changesReport, compareSnapshots, KvSnapshot, stateName } from './kv-snapshot.js';
import { KV_SNAPSHOT } from './sources.js';

const snapshot = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));

describe('the collected session', () => {
  it('has every college and course of the 2027 portal', () => {
    expect(snapshot.session).toBe('2027');
    expect(snapshot.colleges).toHaveLength(86);
    expect(snapshot.colleges.flatMap((c) => c.courses)).toHaveLength(616);
    expect(new Set(snapshot.colleges.map((c) => c.key)).size).toBe(86);
  });

  it('names only courses it lists, each with an interest field', () => {
    const codes = new Set(snapshot.courses.map((c) => c.code));
    expect(snapshot.colleges.flatMap((c) => c.courses).filter((c) => !codes.has(c))).toEqual([]);
    expect(snapshot.courses.filter((c) => fieldsOf(c.code).length === 0)).toEqual([]);
  });
});

describe('buildForm4Plan', () => {
  const plan = buildForm4Plan(snapshot);

  it('has five school packages and 45 vocational courses, each a valid programme with its own ID', () => {
    expect(plan.institutions).toHaveLength(2);
    expect(plan.programmes).toHaveLength(5 + 45);
    expect(new Set(plan.programmes.map((p) => p.id)).size).toBe(50);
    for (const p of plan.programmes) expect(() => Program.create(p.id, { ...p.details, institutionId: p.institutionId })).not.toThrow();
  });

  it('lists the colleges of a course as its campuses, 616 in all, each with its state', () => {
    const campuses = plan.programmes.flatMap((p) => p.details.campuses ?? []);
    expect(campuses).toHaveLength(616);
    expect(campuses).toContain('KV Kluang, Johor');
    expect(new Set(campuses).size).toBe(86);
    expect(campuses.every((c) => MalaysianStates.some((s) => c.endsWith(`, ${s}`)))).toBe(true);
  });

  it('asks Program Sijil for TP3 in five subjects, and Program Kemahiran for the 3M', () => {
    const sijil = kvRules('sijil', snapshot.conditions);
    expect(sijil.flat().filter((r) => r.minGrade === 'TP3')).toHaveLength(6);
    // Reka Bentuk dan Teknologi or Asas Sains Komputer: alternatives in one group.
    expect(sijil.filter((g) => g.length === 2)).toHaveLength(1);
    expect(kvRules('kemahiran', snapshot.conditions).flat().some((r) => r.minGrade)).toBe(false);
  });

  it('writes no college requirement when the portal words its conditions differently', () => {
    const changed = buildForm4Plan({ ...snapshot, conditions: snapshot.conditions.replace('Penguasaan 3', 'Penguasaan 4') });
    expect(changed.programmes.filter((p) => p.requirement)).toHaveLength(5);
  });

  it('takes a new year in the same wording as the same conditions', () => {
    const next = snapshot.conditions.replaceAll('2026', '2027');
    expect(conditionsKnown(next)).toBe(true);
    expect(kvRules('sijil', next).flat().map((r) => r.officialText)).toContain('Tingkatan 3 pada tahun 2027.');
  });
});

describe('names', () => {
  it('writes the capitals of the portal as names and takes the NOSS codes out', () => {
    expect(titled("KOLEJ VOKASIONAL DATO' UNDANG HJ. MUHAMAD SHARIP")).toBe("Kolej Vokasional Dato' Undang Hj. Muhamad Sharip");
    expect(titled('KOLEJ VOKASIONAL (ERT) AZIZAH')).toBe('Kolej Vokasional (ERT) Azizah');
    const batik = 'SENI REKA BATIK (OPERASI PENGELUARAN BATIK (SS-100-3:2013))';
    expect(courseName(batik)).toBe('Seni Reka Batik (Operasi Pengeluaran Batik)');
    expect(nossCodes(batik)).toEqual(['SS-100-3:2013']);
  });

  it('knows the short state names of the portal, and refuses one it does not', () => {
    expect(stateName('N. SEMBILAN')).toBe('Negeri Sembilan');
    expect(stateName('W.P LABUAN')).toBe('WP Labuan');
    expect(() => stateName('ENTAH')).toThrow();
  });
});

describe('the portal pages', () => {
  it('reads courses and states from their lists', () => {
    expect(parseCourses('<select name="aliran"><option value="">PILIH</option><option value="2057">BAKERI &amp; PASTRI</option></select>')).toEqual([{ code: '2057', name: 'BAKERI & PASTRI' }]);
    expect(parseStates('<option value="">-</option><option value="01">JOHOR</option>')).toEqual(['01']);
  });

  it('reads the colleges and the description of a result', () => {
    const row = '<tr> <td width="54">1</td><td>JOHOR</td><td>KOLEJ VOKASIONAL MUAR</td><td>JALAN A<br>84000 MUAR</td></tr>';
    const page = `<td>Penerangan Kursus</td><td>:</td><td align="justify">Belajar&nbsp;membuat roti.</td>${row}`;
    expect(parseOffers(page)).toEqual({ description: 'Belajar membuat roti.', colleges: [{ state: 'JOHOR', name: 'KOLEJ VOKASIONAL MUAR', address: 'JALAN A, 84000 MUAR' }] });
    expect(parseOffers(page.replace('Belajar&nbsp;membuat roti.', '-')).description).toBeNull();
  });

  it('reads the conditions without the page around them', () => {
    expect(parseConditions('<h1>Menu</h1><p>SYARAT UMUM</p><li>Warganegara .</li>Sistem Permohonan Kemasukan')).toBe('SYARAT UMUM Warganegara.');
  });
});

describe('compareSnapshots', () => {
  it('finds nothing between a session and itself', () => {
    expect(changesReport(snapshot, snapshot)).toContain('Tiada perubahan.');
  });

  it('lists what came, what went and what is worded differently', () => {
    const [first, second, ...rest] = snapshot.colleges;
    const after: KvSnapshot = {
      ...snapshot,
      colleges: [{ ...first!, courses: [...first!.courses.slice(1), '2057'] }, ...rest, { ...second!, key: 'kv-baharu', name: 'Kolej Vokasional Baharu', courses: ['2057'] }],
      courses: snapshot.courses.map((c) => (c.code === '2057' ? { ...c, name: 'ROTI' } : c)),
      conditions: `${snapshot.conditions} Baharu.`,
    };
    const c = compareSnapshots(snapshot, after);
    expect(c.newColleges).toEqual(['Kolej Vokasional Baharu']);
    expect(c.goneColleges).toEqual([second!.name]);
    expect(c.newOffers).toEqual([`${first!.name}: ROTI`, 'Kolej Vokasional Baharu: ROTI']);
    expect(c.goneOffers).toHaveLength(1 + second!.courses.length);
    expect(c.renamedCourses).toEqual(['BAKERI DAN PASTRI → ROTI']);
    expect(c.conditionsChanged).toBe(true);
  });
});
