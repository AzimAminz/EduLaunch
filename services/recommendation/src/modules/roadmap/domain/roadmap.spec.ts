import { GradeScales, type StudentSnapshot } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';
import { INTERESTS, grades, school, spm, student, testCatalogue } from '../fixtures/catalogue.js';
import { CatalogueIndex } from './catalogue-index.js';
import { graphProblems } from './graph.js';
import { canProgress, leadsToWork, type UnverifiedQualification } from './progression.js';
import { RoadmapBuilder, type FieldRoadmap, type Roadmap } from './roadmap.js';

/** For the tests that build a roadmap for every grade or every field, hundreds in all: seconds on a slow machine. */
const EXHAUSTIVE_MS = 60_000;

const index = testCatalogue();
const build = (s: Partial<StudentSnapshot>, field: string | null = null, viewAs: UnverifiedQualification | null = null) => new RoadmapBuilder(index, student(s), { viewAs }).build(field);

const core = { 'Bahasa Melayu': 'B', 'Bahasa Inggeris': 'B', Sejarah: 'C', 'Pendidikan Islam': 'B' };
const science = (grade: string, over: Record<string, string> = {}) => grades('spm', { ...core, Matematik: grade, 'Matematik Tambahan': grade, Fizik: grade, Kimia: grade, Biologi: grade, ...over });
const lower = (over: Record<string, string>) => grades('school', { 'Bahasa Melayu': 'B', 'Bahasa Inggeris': 'B', Sejarah: 'C', Matematik: 'B', Sains: 'B', ...over });

const routes = (r: Roadmap) => r.selected!.routes.map((x) => x.key);
const route = (r: Roadmap, key: string) => r.selected!.routes.find((x) => x.key === key)!;
const pick = (r: Roadmap, kind: string) => r.picks.find((p) => p.kind === kind);
const target = (f: FieldRoadmap | null, subjectId: string) => f!.targets!.subjects.find((t) => t.subjectId === subjectId);
const rank = (g: string) => (GradeScales.spm as readonly string[]).indexOf(g);

/** What must hold for every student, whatever their results. */
function checkSound(r: Roadmap) {
  const s = r.selected;
  if (!s) return;
  expect(graphProblems(s.graph)).toEqual([]);
  for (const x of s.routes) {
    let before = r.stage;
    for (const step of x.steps) {
      expect(canProgress(before, step.qualification)).toBe(true);
      expect(step.work).toBe(leadsToWork(step.qualification));
      before = step.qualification;
    }
    expect(leadsToWork(before)).toBe(true);
    if (x.standing === 'eligible' && x.spm) expect(x.spm.eligible).toBeGreaterThan(0);
  }
  const t = s.targets;
  if (t) {
    expect(t.opens.required).toBeGreaterThanOrEqual(t.opens.now);
    expect(t.opens.suggested).toBeGreaterThanOrEqual(t.opens.required);
    expect(t.opens.total).toBeGreaterThanOrEqual(t.opens.suggested);
  }
}

describe('Form 1 to 3', () => {
  it('1. Form 1, likes science: school and packages, no grade is a promise and no institution is named', () => {
    const r = build({ educationLevel: 'form1_3', riasec: INTERESTS.computing, grades: lower({ Matematik: 'A', Sains: 'A' }) }, 'chemistry');
    checkSound(r);
    expect(r.stage).toBe('lower_secondary');
    expect(r.selected!.routes.every((x) => x.standing === 'verify')).toBe(true);
    const [first] = r.selected!.streams;
    expect(first!.name).toMatch(/STEM [AB]/);
    expect(first!.opens!.open).toBe(first!.opens!.total);
  });

  it('2. Form 2, weak in Mathematics: Mathematics comes first, with a goal a few steps away', () => {
    const r = build({ educationLevel: 'form1_3', riasec: INTERESTS.handsOn, grades: lower({ Matematik: 'E' }) }, 'mechanical_engineering');
    checkSound(r);
    const [first] = r.selected!.targets!.subjects;
    expect(first).toMatchObject({ subjectId: school('Matematik'), current: 'E', required: 'C', priority: 'high', blocks: true });
    expect(first!.steps).toBeLessThanOrEqual(3);
    expect(r.selected!.streams.find((s) => /STEM A/.test(s.name))!.standing).not.toBe('eligible');
  });

  it('3. Form 3, likes IT but unsure of the stream: packages are compared by what they open', () => {
    const r = build({ educationLevel: 'form1_3', riasec: INTERESTS.computing, grades: lower({}) }, 'computer_science');
    const opens = Object.fromEntries(r.selected!.streams.filter((s) => s.kind === 'school').map((s) => [s.name.slice(0, 13), s.opens!.open]));
    expect(opens['Pakej STEM A ']).toBeGreaterThanOrEqual(opens['Pakej Sastera']!);
    expect(r.selected!.streams).toHaveLength(new Set(r.selected!.streams.map((s) => s.programId)).size);
  });

  it('4. Form 3, healthcare: medicine needs the full pure science package', () => {
    const r = build({ educationLevel: 'form1_3', riasec: INTERESTS.health, grades: lower({}) }, 'medicine');
    expect(r.selected!.streams[0]!.name).toContain('STEM A');
    expect(r.selected!.streams.find((s) => /Sastera/.test(s.name))!.opens!.open).toBe(0);
    expect(routes(r)).not.toContain('dvm');
    expect(target(r.selected, school('Sains'))!.share).toBe(1);
  });

  it('offers vocational college only where its diploma is accepted, and says SVM comes before DVM', () => {
    const r = build({ educationLevel: 'form1_3', riasec: INTERESTS.handsOn, grades: lower({}) }, 'mechanical_engineering');
    expect(route(r, 'dvm').steps.map((s) => s.qualification)).toEqual(['vocational_college', 'svm', 'dvm', 'degree']);
    expect(r.selected!.streams.some((s) => s.kind === 'college')).toBe(true);
  });
});

describe('Form 4 and 5', () => {
  const form45 = (g: StudentSnapshot['grades'], riasec = INTERESTS.computing) => ({ educationLevel: 'form4_5' as const, isTargetBased: true, riasec, grades: g });

  it('5. Form 4, improving: the plan changes with the results', () => {
    const before = build(form45(science('D')), 'computer_science');
    const after = build(form45(science('C')), 'computer_science');
    checkSound(before);
    checkSound(after);
    expect(after.selected!.targets!.opens.now).toBeGreaterThan(before.selected!.targets!.opens.now);
    expect(before.selected!.targets!.mode).toBe('spm');
  });

  it('6. Form 5, trial below what Medicine asks: what to raise, checked by the engine, and not a refusal', () => {
    const r = build(form45(science('C', { Matematik: 'B' }), INTERESTS.health), 'medicine');
    checkSound(r);
    const t = r.selected!.targets!;
    for (const name of ['Biologi', 'Kimia', 'Fizik']) expect(target(r.selected, spm(name))).toMatchObject({ current: 'C', required: 'B', suggested: 'B', steps: 2, priority: 'high' });
    expect(target(r.selected, spm('Matematik'))!.priority).toBe('done');
    expect(t.opens.suggested).toBeGreaterThan(t.opens.now);
    expect(route(r, 'foundation').standing).toBe('not_yet');
  });

  it('7. Form 5, already meeting: open now, nothing marked high', () => {
    const r = build(form45(science('A')), 'computer_science');
    expect(route(r, 'foundation')).toMatchObject({ standing: 'eligible', narrow: false });
    expect(r.selected!.targets!.subjects.every((s) => s.priority !== 'high')).toBe(true);
    expect(r.selected!.targets!.opens.now).toBe(r.selected!.targets!.opens.total);
  });

  it('never sets a target below the minimum, below the current grade, or a leap that is not realistic', () => {
    for (const grade of GradeScales.spm) {
      for (const field of ['medicine', 'computer_science', 'accounting', 'nursing']) {
        const r = build(form45(science(grade)), field);
        checkSound(r);
        for (const t of r.selected!.targets!.subjects) {
          expect(rank(t.suggested)).toBeLessThanOrEqual(rank(t.required));
          if (t.current && t.steps) expect(rank(t.current) - rank(t.suggested)).toBe(t.steps);
          if (t.steps && t.steps > 3) expect(t.suggested).toBe(t.required);
        }
      }
    }
  }, EXHAUSTIVE_MS);
});

describe('after SPM', () => {
  it('8. to a Diploma in Computer Science: work after it, or on to a degree', () => {
    const r = build({ riasec: INTERESTS.computing, grades: grades('spm', { ...core, Matematik: 'C', Sains: 'C', Perniagaan: 'C' }) }, 'computer_science');
    checkSound(r);
    expect(route(r, 'diploma').standing).toBe('eligible');
    expect(route(r, 'diploma').steps.map((s) => [s.qualification, s.work])).toEqual([['diploma', true], ['degree', true]]);
  });

  it('9. to Asasi Sains: then a degree, never a job', () => {
    const r = build({ riasec: INTERESTS.computing, grades: science('B') }, 'chemistry');
    expect(route(r, 'foundation')).toMatchObject({ standing: 'eligible' });
    expect(route(r, 'foundation').steps.map((s) => s.qualification)).toEqual(['foundation', 'degree']);
    expect(r.selected!.graph.edges).not.toContainEqual(expect.objectContaining({ from: 'foundation', type: 'LEADS_TO' }));
  });

  it('10. to TVET: SKM then DKM, to be confirmed because no intake requirement is published', () => {
    const r = build({ riasec: INTERESTS.handsOn, grades: grades('spm', { ...core, Matematik: 'E', Sains: 'E' }) }, 'mechanical_engineering');
    checkSound(r);
    expect(route(r, 'skm')).toMatchObject({ standing: 'verify' });
    expect(route(r, 'skm').steps.map((s) => s.qualification)).toEqual(['skm', 'dkm', 'degree']);
  });

  it('11. first choice out of reach: says why, does not ask to raise a finished SPM, and offers another direction', () => {
    const r = build({ riasec: INTERESTS.health, grades: grades('spm', { ...core, Matematik: 'D', Sains: 'C', Perniagaan: 'B' }) }, 'medicine');
    checkSound(r);
    expect(r.selected!.routes.every((x) => x.standing === 'not_yet')).toBe(true);
    expect(r.selected!.targets!.mode).toBe('fixed');
    expect(target(r.selected, spm('Biologi'))).toMatchObject({ current: null, steps: null, priority: 'high' });
    expect(pick(r, 'best')!.field).not.toBe('medicine');
    expect(['eligible', 'almost', 'verify']).toContain(r.fields.find((f) => f.key === pick(r, 'best')!.field)!.standing);
  });

  it('does not open a degree through STPM when the student never took the subject in SPM', () => {
    const r = build({ grades: grades('spm', { ...core, Matematik: 'A', Sains: 'A' }) }, 'medicine');
    expect(route(r, 'stpm').spm!.eligible).toBe(0);
  });

  it("marks KPM's matriculation and Form 6 intake as to be confirmed even when the degree's SPM conditions are met", () => {
    const r = build({ grades: science('A') }, 'medicine');
    for (const key of ['matriculation', 'stpm']) expect(route(r, key)).toMatchObject({ standing: 'verify', steps: [{ reach: null }, { standing: 'later' }] });
    expect(route(r, 'matriculation').spm!.eligible).toBeGreaterThan(0);
  });
});

describe('after a certificate, SVM or SKM', () => {
  const holder = (q: StudentSnapshot['higherQualification'], over: Partial<StudentSnapshot> = {}) => ({ educationLevel: 'after_certificate' as const, higherQualification: q, riasec: INTERESTS.handsOn, grades: grades('spm', { ...core, Matematik: 'C', Sains: 'C' }), ...over });

  it('12. certificate: a diploma next, then a degree', () => {
    const r = build(holder('certificate'), 'mechanical_engineering');
    checkSound(r);
    expect(routes(r)).toEqual(['diploma']);
    expect(route(r, 'diploma').steps.map((s) => s.qualification)).toEqual(['diploma', 'degree']);
  });

  it('SVM goes to DVM or a diploma, SKM to DKM or a diploma', () => {
    expect(routes(build(holder('svm'), 'mechanical_engineering')).sort()).toEqual(['diploma', 'dvm']);
    expect(routes(build(holder('skm'), 'mechanical_engineering')).sort()).toEqual(['diploma', 'dkm']);
  });
});

describe('degree entry', () => {
  const basic = grades('spm', { ...core, Matematik: 'B', 'Matematik Tambahan': 'C', Fizik: 'B', Kimia: 'B', Biologi: 'B' });
  const holder = (q: StudentSnapshot['higherQualification'], over: Partial<StudentSnapshot> = {}) => ({ educationLevel: 'after_preu' as const, higherQualification: q, riasec: INTERESTS.computing, grades: basic, cgpa: 3.5, muetBand: 4, ...over });
  const onlyDegree = (r: Roadmap) => {
    checkSound(r);
    expect(r.selected!.routes.map((x) => x.steps.map((s) => s.qualification))).toEqual([['degree']]);
  };

  it('13. DVM: its own route, general conditions only, so never "eligible"', () => {
    const r = build(holder('dvm', { riasec: INTERESTS.handsOn }), 'mechanical_engineering');
    onlyDegree(r);
    expect(r.selected!.routes[0]!.steps[0]).toMatchObject({ standing: 'verify', conditions: { generalOnly: true, cgpa: null } });
  });

  it('14. DKM: no degree is offered in a field that does not accept it', () => {
    const r = build(holder('dkm', { riasec: INTERESTS.handsOn, cgpa: null }), 'mechanical_engineering');
    onlyDegree(r);
    expect(route(r, 'degree').standing).toBe('verify');
    const medicine = build(holder('dkm', { cgpa: null }), 'medicine');
    expect(medicine.selected!.routes).toEqual([]);
    expect(medicine.fields.find((f) => f.key === 'medicine')!.route).toBeNull();
  });

  it('a diploma holder is not told they can enter Medicine on Syarat Am alone', () => {
    const r = build(holder('diploma'), 'computer_science');
    onlyDegree(r);
    expect(route(r, 'degree').standing).toBe('verify');
    expect(r.selected!.graph.edges).toContainEqual({ from: 'diploma', to: 'career:computer_science', type: 'LEADS_TO' });
  });

  it('15. Asasi: degrees only, checked with PNGK and MUET', () => {
    const r = build(holder('foundation', { grades: [...basic, ...grades('foundation', { Matematik: 'A', Fizik: 'A', Kimia: 'A' })] }), 'computer_science');
    onlyDegree(r);
    expect(route(r, 'degree').standing).toBe('eligible');
    expect(r.selected!.targets!.numbers.map((n) => n.kind)).toEqual(['cgpa', 'muet']);
    expect(r.selected!.graph.edges.some((e) => e.type === 'LEADS_TO' && e.from === 'foundation')).toBe(false);
  });

  it('16. Matrikulasi: a low PNGK is short of the field, and the plan says what PNGK it asks', () => {
    const r = build(holder('matriculation', { cgpa: 2.1, grades: [...basic, ...grades('matriculation', { Matematik: 'B', Fizik: 'B', Kimia: 'B' })] }), 'medicine');
    onlyDegree(r);
    expect(route(r, 'degree').standing).toBe('not_yet');
    const cgpa = r.selected!.targets!.numbers.find((n) => n.kind === 'cgpa')!;
    expect(cgpa.required).toBeGreaterThanOrEqual(3);
  });

  it('17. STPM, strong: eligible, and three directions with reasons', () => {
    const r = build(holder('stpm', { cgpa: 3.9, muetBand: 5, grades: [...basic, ...grades('stpm', { 'Pengajian Am': 'A', Biologi: 'A', Fizik: 'A', Kimia: 'A' })] }));
    onlyDegree(r);
    expect(pick(r, 'best')!.reasons).toContainEqual(expect.objectContaining({ code: 'interest' }));
    expect(r.fields.find((f) => f.key === pick(r, 'best')!.field)!.standing).toBe('eligible');
  });

  it('18. STPM, mixed: some fields open, some not', () => {
    const r = build(holder('stpm', { cgpa: 2.5, muetBand: 2, riasec: INTERESTS.social, grades: [...basic, ...grades('stpm', { 'Pengajian Am': 'C', Sejarah: 'C+', Ekonomi: 'C' })] }));
    expect(new Set(r.fields.map((f) => f.standing)).size).toBeGreaterThan(1);
    expect(r.fields.find((f) => f.key === 'medicine')!.standing).toBe('not_yet');
  });

  it('A-Level goes to a degree, always to be confirmed', () => {
    const r = build(holder('a_level', { grades: basic }), 'medicine');
    onlyDegree(r);
    expect(route(r, 'degree')).toMatchObject({ standing: 'verify', steps: [{ conditions: null }] });
    expect(r).toMatchObject({ unverified: true, selected: { targets: null } });
  });
});

describe('qualifications without verified requirements', () => {
  it('19. IGCSE: the usual next steps, all to be confirmed, with no target grades made up', () => {
    const r = build({ riasec: INTERESTS.computing }, 'computer_science', 'igcse');
    checkSound(r);
    expect(r).toMatchObject({ stage: 'igcse', unverified: true });
    expect(routes(r).sort()).toEqual(['diploma', 'foundation']);
    expect(r.selected!.routes.every((x) => x.standing === 'verify' && x.steps.every((s) => s.reach === null))).toBe(true);
    expect(r.selected!.targets).toBeNull();
  });

  it.each(['ib', 'stam'] as const)('%s goes to a degree only, to be confirmed', (q) => {
    const r = build({}, 'accounting', q);
    expect(r.selected!.routes.map((x) => [x.standing, ...x.steps.map((s) => s.qualification)])).toEqual([['verify', 'degree']]);
  });
});

describe('profiles that are incomplete or pull two ways', () => {
  it('20. nothing entered: says what is missing and suggests nothing', () => {
    const r = build({});
    expect(r).toMatchObject({ missing: ['results', 'interest'], picks: [], selected: null });
    expect(build({}, 'accounting').selected!.routes[0]!.standing).toBe('no_results');
  });

  it('asks for MUET before judging a degree', () => {
    const r = build({ educationLevel: 'after_preu', higherQualification: 'stpm', cgpa: 3, grades: science('B'), riasec: INTERESTS.computing }, 'chemistry');
    expect(r.missing).toEqual(['muet']);
    expect(route(r, 'degree').standing).toBe('no_results');
  });

  it('21. strong science results, interests elsewhere: interest leads, science stays an option', () => {
    const r = build({ riasec: INTERESTS.business, grades: science('A') });
    expect(['business_management', 'accounting', 'hospitality_culinary']).toContain(pick(r, 'best')!.field);
    expect(r.fields.find((f) => f.key === 'medicine')!.interest).not.toBe('high');
    expect(route(build({ riasec: INTERESTS.business, grades: science('A') }, 'medicine'), 'foundation').standing).toBe('eligible');
  });

  it('22. changing the wanted field changes the road, not the suggestions', () => {
    const s = { riasec: INTERESTS.computing, grades: science('B') };
    const [a, b] = [build(s, 'computer_science'), build(s, 'nursing')];
    expect([a.selected!.key, b.selected!.key]).toEqual(['computer_science', 'nursing']);
    expect(a.picks).toEqual(b.picks);
    expect(build(s, 'no_such_field').selected!.key).toBe(pick(a, 'best')!.field);
  });

  it('gives an alternative in another group of fields than the best fit', () => {
    const r = build({ riasec: INTERESTS.computing, grades: science('B') });
    const group = (k: string) => r.fields.find((f) => f.key === k)!.group;
    expect(group(pick(r, 'alternative')!.field)).not.toBe(group(pick(r, 'best')!.field));
    expect(new Set(r.picks.map((p) => p.field)).size).toBe(r.picks.length);
  });
});

describe('every level in every field', () => {
  const levels: Array<Partial<StudentSnapshot>> = [
    { educationLevel: 'form1_3', grades: lower({}) },
    { educationLevel: 'form4_5', grades: science('C') },
    { educationLevel: 'after_spm', grades: science('D') },
    ...(['certificate', 'svm', 'skm'] as const).map((higherQualification) => ({ educationLevel: 'after_certificate' as const, higherQualification, grades: science('D') })),
    ...(['stpm', 'matriculation', 'foundation', 'a_level', 'diploma', 'dvm', 'dkm'] as const).map((higherQualification) => ({ educationLevel: 'after_preu' as const, higherQualification, cgpa: 3, muetBand: 3, grades: science('C') })),
  ];
  it('keeps to the progression table', () => {
    for (const s of levels) for (const riasec of [null, INTERESTS.social]) for (const field of index.fieldsOfStudy.keys()) checkSound(build({ ...s, riasec }, field));
  }, EXHAUSTIVE_MS);
});

describe('kinds of foundation and diploma to choose from', () => {
  it('lists each once, only those that lead to the field, and names no institution', () => {
    const { foundations, diplomas } = build({ grades: science('A') }, 'computer_science').selected!;
    expect(foundations.length).toBeGreaterThan(0);
    expect(foundations.filter((k) => /TESL|Undang|Perakaunan|Agrisains|Pengurusan/.test(k.name))).toEqual([]);
    for (const list of [foundations, diplomas]) {
      expect(new Set(list.map((k) => k.name)).size).toBe(list.length);
      expect(list.filter((k) => /UiTM|UKM|KPM|Kampus/.test(k.name))).toEqual([]);
    }
  });

  it('puts the ones made for the field before those for a whole stream, as long as the student can (almost) enter', () => {
    const within = build({ grades: science('A') }, 'computer_science').selected!.foundations.filter((k) => k.standing === 'eligible' || k.standing === 'almost').map((k) => k.name);
    const general = within.findIndex((n) => /^Asasi (Sains|STEM)$/.test(n));
    expect(general).toBeGreaterThan(0);
    expect(within.slice(general).filter((n) => /Komputer|Pengkomputeran|Teknologi Maklumat/.test(n))).toEqual([]);
  });

  it('follows the student\'s results, and judges nobody without SPM results', () => {
    const fitting = (r: Roadmap) => r.selected!.foundations;
    expect(fitting(build({ grades: science('A') }, 'computer_science')).some((k) => k.standing === 'eligible')).toBe(true);
    expect(fitting(build({ grades: science('G') }, 'computer_science')).some((k) => k.standing === 'eligible')).toBe(false);
    for (const r of [build({}, 'computer_science'), build({ educationLevel: 'form1_3', grades: lower({}) }, 'computer_science'), build({ grades: science('A') }, 'computer_science', 'igcse')])
      expect(r.selected!.foundations.every((k) => k.standing === null)).toBe(true);
  });
});

describe('programmes, skills and vocational courses of a field', () => {
  const field = 'mechanical_engineering';

  it('lists its degrees by name, without campuses or honours, in the student\'s reach first', () => {
    const { degrees } = build({ grades: science('A') }, field).selected!;
    expect(degrees.length).toBeGreaterThan(1);
    expect(new Set(degrees.map((k) => k.name)).size).toBe(degrees.length);
    expect(degrees.filter((k) => /Kepujian\)?$|Kampus/.test(k.name))).toEqual([]);
    // The name can be searched for: it begins the published one.
    expect(degrees.every((k) => k.source.startsWith(k.name))).toBe(true);
    expect(degrees[0]!.standing).toBe('eligible');
    expect(build({ grades: science('G') }, field).selected!.degrees.some((k) => k.standing === 'eligible')).toBe(false);
  });

  it('judges no degree for a diploma holder: their own conditions are not published', () => {
    const { degrees } = build({ educationLevel: 'after_preu', higherQualification: 'diploma', cgpa: 3.8, muetBand: 4, grades: science('A') }, field).selected!;
    expect(degrees.every((k) => k.standing === null)).toBe(true);
  });

  it('lists skills courses once, with their levels, the most taught first, and only those of the field', () => {
    const course = (name: string, level: number, centres: number, key: string | null = field) => ({ name, level, centres, field: key });
    const college = index.collegeCourses[0]!;
    const withSkills = new CatalogueIndex({
      ...index.data,
      skills: {
        readAt: '2026-12-31T00:00:00Z',
        courses: [course('Pelarikan', 3, 2), course('Pelarikan', 2, 5), course('Kimpalan', 2, 9), course('Kimpalan', 4, 1), course('Kimpalan', 5, 1), course('Dandanan', 2, 90, null), course('Pastri', 2, 50, 'hospitality_culinary')],
        colleges: [{ name: college.name, field }],
        related: [],
      },
    });
    const { skills, colleges } = new RoadmapBuilder(withSkills, student({ grades: science('A') })).build(field).selected!;
    expect(skills).toEqual([
      { qualification: 'skm', name: 'Kimpalan', levels: [2], centres: 9, from: null },
      { qualification: 'skm', name: 'Pelarikan', levels: [2, 3], centres: 5, from: null },
      { qualification: 'dkm', name: 'Kimpalan', levels: [4], centres: 1, from: null },
    ]);
    expect(colleges.map((c) => c.name)).toEqual([college.name]);
  });

  it('lists what also prepares for the field after its own, and says which field it belongs to', () => {
    const own = index.fieldsOfStudy.get(field)!.diplomas;
    const [diploma] = index.data.programmes.filter((p) => p.studyLevel === 'diploma' && p.name === 'Diploma Sains Komputer');
    const to = (key: string, related: Array<{ kind: 'programme' | 'course'; name: string; fields: string[] }>) => {
      const courses = [{ name: 'Pembangunan Aplikasi', level: 3, centres: 9, field: 'software_engineering' }, { name: 'Kimpalan', level: 3, centres: 4, field }];
      return new RoadmapBuilder(new CatalogueIndex({ ...index.data, skills: { readAt: null, colleges: [], courses, related } }), student({ grades: science('A') })).build(key).selected!;
    };
    const with_ = to(field, [{ kind: 'programme', name: diploma!.name, fields: [field] }, { kind: 'course', name: 'Pembangunan Aplikasi', fields: [field] }]);
    expect(with_.diplomas.filter((k) => k.from)).toEqual([expect.objectContaining({ name: 'Diploma Sains Komputer', from: 'computer_science' })]);
    expect(with_.diplomas).toHaveLength(new Set(own.map((p) => p.name)).size + 1);
    expect(with_.skills.map((s) => [s.name, s.from])).toEqual([['Kimpalan', null], ['Pembangunan Aplikasi', 'software_engineering']]);
    // A course, not a programme, of that name; and nothing said: neither is listed.
    const without = to(field, [{ kind: 'course', name: diploma!.name, fields: [field] }]);
    expect(without.diplomas.every((k) => k.from === null)).toBe(true);
    expect(without.skills.map((s) => s.name)).toEqual(['Kimpalan']);
  });

  it('opens the diploma route to a field whose own list has none', () => {
    const programmes = index.data.programmes.filter((p) => !(p.studyLevel === 'diploma' && index.fieldsOfStudy.get(field)!.diplomas.includes(p)));
    const keys = (fields: string[]) => new RoadmapBuilder(new CatalogueIndex({ ...index.data, programmes, skills: { readAt: null, colleges: [], courses: [], related: [{ kind: 'programme', name: 'Diploma Sains Komputer', fields }] } }), student({ grades: science('A') })).build(field).selected!.routes.map((r) => r.key);
    expect(keys([])).not.toContain('diploma');
    expect(keys([field])).toContain('diploma');
  });

  it('offers no way in through SKM or a certificate where there is nothing to choose', () => {
    const keys = (courses: Array<{ name: string; level: number; centres: number; field: string }>, certificates: boolean) => {
      const own = index.fieldsOfStudy.get(field)!.diplomas[0]!;
      const programmes = [...index.data.programmes.filter((p) => p.studyLevel !== 'certificate'), ...(certificates ? [{ ...own, id: '00000000-0000-4000-8000-00000000c001', name: 'Sijil Kejuruteraan Mekanikal', studyLevel: 'certificate' as const }] : [])];
      const data = new CatalogueIndex({ ...index.data, programmes, skills: { readAt: null, colleges: [], related: [], courses } });
      return new RoadmapBuilder(data, student({ grades: science('A') })).build(field).selected!.routes.map((r) => r.key);
    };
    const [mine, other] = [field, 'nursing'].map((f) => ({ name: 'Kimpalan', level: 2, centres: 1, field: f }));
    expect(keys([mine!], true)).toEqual(expect.arrayContaining(['skm', 'certificate']));
    const none = keys([other!], false);
    expect(none).not.toContain('skm');
    expect(none).not.toContain('certificate');
  });
});
