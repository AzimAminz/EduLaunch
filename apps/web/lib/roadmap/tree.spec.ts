import { describe, expect, it } from 'vitest';
import { buildTree, planPath, programmeCareerNodes, shortProgrammeName, type TreeInput } from './tree';

const texts: TreeInput['t'] = {
  routes: { form4_stream: { name: 'Aliran' }, spm: { name: 'SPM' }, foundation: { name: 'Asasi' }, matriculation: { name: 'Matrikulasi' }, stpm: { name: 'STPM' }, diploma: { name: 'Diploma' }, tvet: { name: 'TVET' }, degree: { name: 'Ijazah' } },
  reachable: '{count} padanan',
  noMatch: 'Tiada padanan',
  eligible: 'Layak', generalOnly: 'Syarat am dipenuhi',
  almost: 'Hampir layak',
  notYet: 'Belum layak',
  more: '+{count} lagi',
  takeInterest: 'Ambil Quest Minat',
  interestFit: { high: 'Tinggi', medium: 'Sederhana', low: 'Rendah' },
  paths: { work: 'Kerja sekarang', degree: 'Sambung Ijazah', both: 'Kerja dulu' },
  careers: '{count} kerjaya',
  degrees: '{count} Ijazah',
  addResult: 'Masukkan keputusan',
  chooseField: 'Pilih bidang',
  preparing: 'Sedang disediakan',
  bothSub: 'Bandingkan gaji',
  branches: { school: 'Sekolah menengah', college: 'Kolej Vokasional' },
  packages: '{count} pakej',
  courses: '{count} kursus',
  colleges: '{count} kolej',
};

const rec = (id: string, studyLevel: string, eligibility: 'eligible' | 'almost' | 'not_yet', score = 0) => ({
  programId: id,
  programName: `Program ${id}`,
  eligibility,
  score,
  details: { institutionId: null, studyLevel, durationSemesters: 6, averageMerit: null, interest: null, continuity: null },
});

const input = (over: Partial<TreeInput>): TreeInput => ({
  level: 'after_spm',
  higherQualification: null,
  nowLabel: 'Lepasan SPM',
  lang: 'ms',
  items: [],
  plan: { programId: null, career: null },
  planProgramme: null,
  institution: () => 'Universiti Teknikal Malaysia Melaka',
  institutionShort: () => 'UTeM',
  isCollege: (id) => id === 'kv',
  levelName: (l) => l,
  diploma: null,
  recommendationsHref: '/ms/cadangan',
  resultsHref: '/ms/dokumen',
  interestHref: '/ms/penilaian-minat',
  t: texts,
  ...over,
});

describe('buildTree', () => {
  it('puts the routes after SPM under the student, with their best reachable programmes and "+N more"', () => {
    const items = [rec('a', 'diploma', 'almost', 9), rec('b', 'diploma', 'eligible', 1), rec('c', 'diploma', 'eligible', 5), rec('d', 'diploma', 'eligible', 3), rec('e', 'diploma', 'not_yet', 99)];
    const root = buildTree(input({ items }));
    expect(root.children.map((c) => c.title)).toEqual(['Asasi', 'Matrikulasi', 'STPM', 'Diploma', 'TVET']);
    const diploma = root.children.find((c) => c.id === 'r:diploma')!;
    expect(diploma.sub).toBe('4 padanan');
    expect(diploma.children.map((c) => c.id)).toEqual(['p:c', 'p:d', 'p:b', 'more:diploma']);
    expect(root.children.find((c) => c.id === 'r:stpm')!.tone).toBe('muted');
  });

  it('keeps the planned programme on its route and marks the way to it', () => {
    const items = [rec('a', 'diploma', 'eligible', 9), rec('b', 'diploma', 'eligible', 8), rec('c', 'diploma', 'eligible', 7), rec('z', 'diploma', 'almost', 0)];
    const root = buildTree(input({ items, plan: { programId: 'z', career: null }, planProgramme: { id: 'z', name: 'Program z', studyLevel: 'diploma', institutionId: null, durationSemesters: 6 } }));
    const diploma = root.children.find((c) => c.id === 'r:diploma')!;
    expect(diploma.tone).toBe('plan');
    expect(diploma.children[0]).toMatchObject({ id: 'p:z', tone: 'plan', sub: 'UTeM · Hampir layak' });
    expect(planPath(root)).toEqual(['r:diploma', 'p:z']);
  });

  it('gives Form 1–3 two ways: a school package, and a Kolej Vokasional course taught at several colleges', () => {
    const at = (id: string, institutionId: string | null, colleges = 1) => ({ ...rec(id, 'form4_stream', 'eligible'), details: { ...rec(id, 'form4_stream', 'eligible').details, institutionId, campuses: Array.from({ length: colleges }, (_, i) => `KV Ujian ${i}, Johor`) } });
    const root = buildTree(input({ level: 'form1_3', items: [at('stem', 'kpm'), at('elektrik', 'kv', 56), at('marin', 'kv')] }));
    expect(root.children.map((c) => [c.id, c.sub])).toEqual([['b:school', '1 pakej'], ['b:college', '2 kursus']]);
    expect(root.children[1]!.children.map((c) => c.sub)).toEqual(['56 kolej', 'KV Ujian 0, Johor']);
  });

  it('keeps the vocational way in view while it has no courses yet', () => {
    const root = buildTree(input({ level: 'form1_3', items: [rec('stem', 'form4_stream', 'eligible')] }));
    expect(root.children[1]).toMatchObject({ id: 'b:college', tone: 'muted', sub: 'Sedang disediakan', children: [] });
  });

  it('says "general requirements met", not "eligible", when only Syarat Am was checked', () => {
    const r = rec('x', 'degree', 'eligible');
    const root = buildTree(input({ level: 'after_preu', higherQualification: 'diploma', items: [{ ...r, details: { ...r.details, generalOnly: true } }], diploma: { hasResult: true, nec: '0613', groups: [] } }));
    const node = root.children.find((c) => c.id === 'path:degree')!.children[0]!;
    expect(node.sub).toContain('Syarat am dipenuhi');
    expect(node.info).toMatchObject({ kind: 'programme', eligibility: 'general_only' });
  });

  it('gives a diploma holder three paths, built from the diploma field', () => {
    const groups = [{ code: '2512', title: 'Pembangun Perisian', titleEn: null, critical: true, salaries: [{ qualification: 'Diploma', amount: 2520 }, { qualification: 'Ijazah', amount: 4360 }], occupations: [] }];
    const root = buildTree(input({ level: 'after_preu', higherQualification: 'diploma', items: [rec('x', 'degree', 'eligible')], diploma: { hasResult: true, nec: '0613', groups } }));
    expect(root.children.map((c) => [c.id, c.sub])).toEqual([
      ['path:work', '1 kerjaya'],
      ['path:degree', '1 Ijazah'],
      ['path:both', 'Bandingkan gaji'],
    ]);
    expect(root.children[0]!.children[0]).toMatchObject({ title: 'Pembangun Perisian', sub: 'RM2,520' });
    expect(root.children[2]!.info).toEqual({ kind: 'both', compared: { diploma: { min: 2520, max: 2520 }, degree: { min: 4360, max: 4360 } } });
  });

  it('says what is missing when a diploma holder has no result yet', () => {
    const root = buildTree(input({ level: 'after_preu', higherQualification: 'dkm', diploma: { hasResult: false, nec: null, groups: [] } }));
    expect(root.children[0]).toMatchObject({ sub: 'Masukkan keputusan', tone: 'muted' });
  });
});

describe('programmeCareerNodes', () => {
  it('lists the official page careers first, then MASCO groups, without the same title twice', () => {
    const groups = [
      { code: '2512', title: 'Pembangun Perisian', titleEn: null, critical: false, salaries: [{ qualification: 'Ijazah', amount: 4360 }], occupations: [] },
      { code: '2511', title: 'Juruanalisis Sistem Komputer', titleEn: null, critical: true, salaries: [], occupations: [] },
    ];
    const nodes = programmeCareerNodes({ programId: 'p', studyLevel: 'degree', careers: ['Pembangun Perisian', 'Jurutera Perisian'], nec: '0613' }, groups, 'ms', 'Jurutera Perisian');
    expect(nodes.map((n) => [n.title, n.sub, n.tone])).toEqual([
      ['Pembangun Perisian', null, 'plain'],
      ['Jurutera Perisian', null, 'plan'],
      ['Juruanalisis Sistem Komputer', null, 'plain'],
    ]);
  });
});

describe('shortProgrammeName', () => {
  it('drops the qualification words every programme on a route shares', () => {
    expect(shortProgrammeName('Ijazah Sarjana Muda Sains Komputer (Keselamatan Komputer) dengan Kepujian')).toBe('Sains Komputer (Keselamatan Komputer)');
    expect(shortProgrammeName('Sarjana Muda Sains Komputer (Bioinformatik) dengan Kepujian')).toBe('Sains Komputer (Bioinformatik)');
    expect(shortProgrammeName('Diploma Sains Komputer')).toBe('Sains Komputer');
    expect(shortProgrammeName('Diploma')).toBe('Diploma');
  });
});
