import { describe, expect, it } from 'vitest';
import { groupCategories, linesFromText, parseRequirementText, readSentence, rulesFromGroup, suggestRules, type MatchableSubject, type TextBlock } from './epanduan-text';

// Real text from ePanduan (UTM, STPM category), as the content service keeps it.
const GENERAL = [
  'SPM',
  'Memiliki Sijil Pelajaran Malaysia (SPM) dengan mendapat sekurang-kurangnya:-',
  '• Gred C bagi matapelajaran BAHASA MELAYU / BAHASA MELAYU (KERTAS JULAI).',
  '• Gred E bagi matapelajaran SEJARAH mulai tahun 2013.',
  'DAN',
  'STPM',
  '• Purata Nilai Gred Kumulatif (PNGK) 2.00.',
  '• DUA (2) Gred C dalam mana-mana matapelajaran yang belum dikira.',
  'DAN',
  'MUET',
  'Mendapat sekurang-kurangnya BAND 1.0 dalam Malaysian University English Test (MUET) untuk peperiksaan yang bermula Sesi 1 tahun 2021.',
].join('\n');

const SPECIAL = [
  '• Mendapat sekurang-kurangnya Gred C dalam TIGA (3) mata pelajaran di peringkat STPM:',
  '  - Mathematics M / Mathematics T',
  '  - Physics',
  '  - Chemistry',
  'ATAU',
  'Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat SPM:',
  '  - Fizik',
  '• Lulus ujian dan / atau temu duga yang ditetapkan oleh Universiti Awam.',
  'Catatan:',
].join('\n');

const SUBJECTS: MatchableSubject[] = [
  { id: 'bm', qualification: 'spm', keywords: ['Bahasa Melayu', 'Malay Language'] },
  { id: 'sej', qualification: 'spm', keywords: ['Sejarah', 'History'] },
  { id: 'fiz', qualification: 'spm', keywords: ['Fizik', 'Physics'] },
  { id: 'fiz-stpm', qualification: 'stpm', keywords: ['Fizik (STPM)', 'Physics'] },
  { id: 'kim-stpm', qualification: 'stpm', keywords: ['Kimia (STPM)', 'Chemistry'] },
  { id: 'mat-stpm', qualification: 'stpm', keywords: ['Matematik T (STPM)', 'Mathematics T'] },
];
const anyGrade = () => true;
const items = (text: string) => parseRequirementText(text).filter((b): b is Extract<TextBlock, { kind: 'item' }> => b.kind === 'item');

describe('parseRequirementText', () => {
  it('reads headings, items with their section, subject lists and DAN / ATAU', () => {
    const blocks = parseRequirementText(GENERAL);
    expect(blocks.filter((b) => b.kind === 'heading').map((b) => b.text)).toEqual(['SPM', 'STPM', 'MUET']);
    expect(blocks.filter((b) => b.kind === 'join').map((b) => b.text)).toEqual(['DAN', 'DAN']);
    expect(items(GENERAL)[1]).toMatchObject({ text: 'Gred C bagi matapelajaran BAHASA MELAYU / BAHASA MELAYU (KERTAS JULAI).', section: 'SPM' });
    expect(items(SPECIAL)[0]!.subjects).toEqual(['Mathematics M / Mathematics T', 'Physics', 'Chemistry']);
  });
});

describe('suggestRules', () => {
  it('turns simple lines into rules', () => {
    const [intro, bm, sejarah, cgpa, credits, muet] = items(GENERAL);
    expect(suggestRules(intro!, SUBJECTS, anyGrade)).toEqual({ kind: 'text', type: 'note' });
    expect(suggestRules(bm!, SUBJECTS, anyGrade)).toMatchObject({ kind: 'rules', rules: [{ type: 'min_grade', subjectId: 'bm', grade: 'C' }] });
    expect(suggestRules(sejarah!, SUBJECTS, anyGrade)).toMatchObject({ rules: [{ subjectId: 'sej', grade: 'E' }] });
    expect(suggestRules(cgpa!, SUBJECTS, anyGrade)).toMatchObject({ rules: [{ type: 'min_cgpa', value: '2.00' }] });
    expect(suggestRules(credits!, SUBJECTS, anyGrade)).toMatchObject({ rules: [{ type: 'min_credits', grade: 'C', value: '2' }] });
    expect(suggestRules(muet!, SUBJECTS, anyGrade)).toMatchObject({ rules: [{ type: 'min_muet', value: '1.0' }] });
  });

  it('writes "N subjects from a list" with the subjects found at that level, and conditions as declarations', () => {
    const [threeOf, oneOf, interview] = items(SPECIAL);
    // THREE of three listed: each one is needed.
    expect(suggestRules(threeOf!, SUBJECTS, anyGrade)).toEqual({
      kind: 'rules',
      rules: ['mat-stpm', 'fiz-stpm', 'kim-stpm'].map((id) => expect.objectContaining({ type: 'min_grade', subjectId: id, grade: 'C', join: 'and' })),
    });
    expect(suggestRules(oneOf!, SUBJECTS, anyGrade)).toMatchObject({ rules: [{ type: 'subjects_from_list', subjectIds: ['fiz'], count: '1' }] });
    expect(suggestRules(interview!, SUBJECTS, anyGrade)).toEqual({ kind: 'text', type: 'declaration' });
  });

  // Found by the eligibility golden set (UT6481004, UC6522002, UT6345003): only one subject of "A / B / C" was kept.
  it('keeps every alternative in "A / B / C", and needs each item when the count covers them all', () => {
    const subjects: MatchableSubject[] = [
      ...SUBJECTS,
      { id: 'bio-stpm', qualification: 'stpm', keywords: ['Biologi (STPM)', 'Biology (STPM)'] },
      { id: 'mat', qualification: 'spm', keywords: ['Matematik', 'Mathematics'] },
      { id: 'addmat', qualification: 'spm', keywords: ['Matematik Tambahan', 'Additional Mathematics'] },
    ];
    const both = items(['• Mendapat sekurang-kurangnya Gred B- dalam DUA (2) mata pelajaran di peringkat STPM:', '  - Mathematics T', '  - Physics / Chemistry / Biology'].join('\n'))[0]!;
    expect(suggestRules(both, subjects, anyGrade)).toEqual({
      kind: 'rules',
      rules: [
        expect.objectContaining({ type: 'min_grade', subjectId: 'mat-stpm', grade: 'B-', join: 'and' }),
        expect.objectContaining({ type: 'subjects_from_list', subjectIds: ['fiz-stpm', 'kim-stpm', 'bio-stpm'], grade: 'B-', count: '1', join: 'and' }),
      ],
    });
    const oneOf = items(['• Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat SPM:', '  - Matematik / Matematik Tambahan'].join('\n'))[0]!;
    expect(suggestRules(oneOf, subjects, anyGrade)).toMatchObject({ rules: [{ type: 'subjects_from_list', subjectIds: ['mat', 'addmat'], count: '1' }] });

    const lines = linesFromText(['• Mendapat sekurang-kurangnya Gred B- dalam DUA (2) mata pelajaran di peringkat STPM:', '  - Mathematics T', '  - Physics / Chemistry'].join('\n'), 'special', subjects, anyGrade);
    expect(lines.map((l) => [l.type, l.join])).toEqual([
      ['min_grade', 'and'],
      ['subjects_from_list', 'and'],
    ]);
  });

  // Real text (UC6522002, Matrikulasi N): (Mathematics and Physics/Chemistry) ATAU (Mathematics and Biology, and SPM Fizik).
  it('turns alternatives of several conditions into conditions that must all be met, with the same meaning', () => {
    const subjects: MatchableSubject[] = [
      { id: 'mat-m', qualification: 'matriculation', keywords: ['Matematik (Matrikulasi)', 'Mathematics (Matriculation)'] },
      { id: 'fiz-m', qualification: 'matriculation', keywords: ['Fizik (Matrikulasi)', 'Physics (Matriculation)'] },
      { id: 'kim-m', qualification: 'matriculation', keywords: ['Kimia (Matrikulasi)', 'Chemistry (Matriculation)'] },
      { id: 'bio-m', qualification: 'matriculation', keywords: ['Biologi (Matrikulasi)', 'Biology (Matriculation)'] },
      { id: 'fiz', qualification: 'spm', keywords: ['Fizik', 'Physics'] },
    ];
    const text = [
      '• Mendapat sekurang-kurangnya PNGK 2.00 pada peringkat Matrikulasi / Asasi.',
      '• Mendapat sekurang-kurangnya Gred C dalam DUA (2) mata pelajaran di peringkat Matrikulasi / Asasi:',
      '  - Mathematics',
      '  - Physics / Chemistry',
      'ATAU',
      'Mendapat sekurang-kurangnya Gred C dalam DUA (2) mata pelajaran di peringkat Matrikulasi / Asasi:',
      '  - Mathematics',
      '  - Biology',
      'Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat SPM:',
      '  - Fizik',
      'Mendapat sekurang-kurangnya BAND 2.0 dalam Malaysian University English Test (MUET).',
    ].join('\n');
    const lines = linesFromText(text, 'special', subjects, anyGrade);
    const shown = lines.map((l) => [l.join, l.type, l.subjectId ?? l.subjectIds.join('+')]);
    expect(shown).toEqual([
      ['and', 'min_cgpa', ''],
      ['and', 'min_grade', 'mat-m'], // in both alternatives: needed on its own
      ['and', 'subjects_from_list', 'fiz-m+kim-m'], // Physics/Chemistry, or else Biology …
      ['or', 'min_grade', 'bio-m'],
      ['and', 'subjects_from_list', 'fiz-m+kim-m'], // … and Physics/Chemistry, or else SPM Fizik
      ['or', 'subjects_from_list', 'fiz'],
      ['and', 'min_muet', ''],
    ]);
  });

  it('leaves a block with a condition to confirm in it for the student to confirm', () => {
    const text = ['• Mendapat sekurang-kurangnya Gred C dalam mata pelajaran Fizik.', 'ATAU', 'Lulus ujian bakat yang ditetapkan.'].join('\n');
    expect(linesFromText(text, 'special', SUBJECTS, anyGrade).map((l) => l.type)).toEqual(['declaration']);
  });

  it('takes the SPM subject when a line names no level', () => {
    const subjects: MatchableSubject[] = [
      { id: 'chem-alevel', qualification: 'a_level', keywords: ['Chemistry (A-Level)', 'Kimia'] },
      { id: 'kim', qualification: 'spm', keywords: ['Kimia', 'Chemistry'] },
    ];
    const line = items(['• Mendapat sekurang-kurangnya Gred C dalam DUA (2) mata pelajaran berikut:', '  - Fizik', '  - Kimia'].join('\n'))[0]!;
    expect(suggestRules(line, subjects, anyGrade)).toMatchObject({ rules: [{ subjectIds: ['kim'] }] });
  });

  it('matches English names of matriculation subjects at that level', () => {
    const subjects: MatchableSubject[] = [
      { id: 'mat', qualification: 'spm', keywords: ['Matematik', 'Mathematics'] },
      { id: 'mat-matrik', qualification: 'matriculation', keywords: ['Matematik (Matrikulasi)', 'Mathematics (Matriculation)', 'Matematik'] },
    ];
    const line = items(['• Mendapat sekurang-kurangnya Gred B- dalam SATU (1) mata pelajaran di peringkat Matrikulasi / Asasi:', '  - Mathematics'].join('\n'))[0]!;
    expect(suggestRules(line, subjects, anyGrade)).toMatchObject({ rules: [{ subjectIds: ['mat-matrik'] }] });
  });

  it('takes both levels for "Matrikulasi / Asasi", and no other level when one is named', () => {
    const subjects: MatchableSubject[] = [
      { id: 'fiz-m', qualification: 'matriculation', keywords: ['Fizik (Matrikulasi)', 'Physics (Matriculation)', 'Physics'] },
      { id: 'fiz-f', qualification: 'foundation', keywords: ['Fizik (Asasi)', 'Physics (Foundation)', 'Physics'] },
      { id: 'ict-stpm', qualification: 'stpm', keywords: ['Information And Communication Technology'] },
      { id: 'mat', qualification: 'spm', keywords: ['Matematik'] },
    ];
    const both = items('• Mendapat sekurang-kurangnya Gred B dalam mata pelajaran Physics di peringkat Matrikulasi / Asasi.')[0]!;
    expect(suggestRules(both, subjects, anyGrade)).toMatchObject({ rules: [{ subjectId: 'fiz-m' }, { subjectId: 'fiz-f' }] });
    const spm = items(['• Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat SPM:', '  - Matematik / Information And Communication Technology'].join('\n'))[0]!;
    expect(suggestRules(spm, subjects, anyGrade)).toMatchObject({ rules: [{ subjectIds: ['mat'] }] });
  });

  it("ignores apostrophes in subject names (Syari'ah)", () => {
    const subjects: MatchableSubject[] = [{ id: 'syariah', qualification: 'stpm', keywords: ['Syariah'] }];
    const line = items("• Mendapat sekurang-kurangnya Gred C dalam mata pelajaran Syari'ah di peringkat STPM.")[0]!;
    expect(suggestRules(line, subjects, anyGrade)).toMatchObject({ rules: [{ subjectId: 'syariah' }] });
  });

  it('keeps a line with an unknown subject as text, and leaves a grade the subject cannot take empty', () => {
    expect(suggestRules(items('• Gred A bagi matapelajaran SENI KHAT.')[0]!, SUBJECTS, anyGrade)).toEqual({ kind: 'text', type: 'note', reason: 'subject' });
    expect(suggestRules(items('• Gred C+ bagi matapelajaran BAHASA MELAYU.')[0]!, SUBJECTS, (_id, g) => g !== 'C+')).toMatchObject({ rules: [{ subjectId: 'bm', grade: null }] });
  });
});

describe('linesFromText', () => {
  it('turns Syarat Am into lines with sections, and Syarat Khas with its ATAU', () => {
    const general = linesFromText(GENERAL, 'general', SUBJECTS, anyGrade);
    expect(general.map((l) => [l.section, l.type])).toEqual([
      ['SPM', 'note'],
      ['SPM', 'min_grade'],
      ['SPM', 'min_grade'],
      ['STPM', 'min_cgpa'],
      ['STPM', 'min_credits'],
      ['MUET', 'min_muet'],
    ]);
    expect(general.every((l) => l.part === 'general')).toBe(true);
    const special = linesFromText(SPECIAL, 'special', SUBJECTS, anyGrade);
    // (Mathematics T and Physics and Chemistry) ATAU SPM Fizik: each of the three, or else Fizik.
    expect(special.map((l) => [l.type, l.join, l.subjectId ?? l.subjectIds.join('+')])).toEqual([
      ['min_grade', 'and', 'mat-stpm'],
      ['subjects_from_list', 'or', 'fiz'],
      ['min_grade', 'and', 'fiz-stpm'],
      ['subjects_from_list', 'or', 'fiz'],
      ['min_grade', 'and', 'kim-stpm'],
      ['subjects_from_list', 'or', 'fiz'],
      ['declaration', 'and', ''],
    ]);
    expect(special[1]!.text).toBe('Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat SPM: Fizik');
  });

  it('reads a line after ATAU that names no exam at the exam of the line before it', () => {
    const subjects: MatchableSubject[] = [
      { id: 'acc-m', qualification: 'matriculation', keywords: ['Accounting'] },
      { id: 'acc-stpm', qualification: 'stpm', keywords: ['Accounting'] },
    ];
    const text = [
      '• Mendapat sekurang-kurangnya Gred C dalam SATU (1) mata pelajaran di peringkat Matrikulasi:',
      '  - Accounting',
      'ATAU',
      'Mendapat sekurang-kurangnya Gred B dalam SATU (1) mata pelajaran berikut:',
      '  - Accounting',
    ].join('\n');
    const lines = linesFromText(text, 'special', subjects, anyGrade);
    expect(lines.map((l) => l.subjectIds.join('+') || l.subjectId)).toEqual(['acc-m', 'acc-m']);
  });
});

describe('groupCategories', () => {
  it('shows categories with the same requirement text once, keeping the order found', () => {
    const groups = groupCategories(
      [
        { jenprog: 'stpm', category: 'S', route: 'stpm', generalRequirements: 'STPM …' },
        { jenprog: 'stpm', category: 'G1', route: 'diploma', generalRequirements: 'DIPLOMA …' },
        { jenprog: 'stpm', category: 'A', route: 'stpm', generalRequirements: 'STPM …' },
      ],
      [
        { category: 'S', status: 'done', text: '• PNGK 2.00' },
        { category: 'A', status: 'done', text: '• PNGK 2.00' },
      ],
    );
    expect(groups.map((g) => g.categories.map((c) => c.category))).toEqual([['S', 'A'], ['G1']]);
    expect(groups[1]!.special).toBeNull();
  });
});

describe('rulesFromGroup', () => {
  const group = (special: string | null) => ({ key: 'g', categories: [{ jenprog: 'stpm', category: 'S', route: 'stpm' }], general: GENERAL, special: special === null ? null : { status: 'done' as const, text: special } });

  it('makes savable rules from both parts, Syarat Khas once read', () => {
    const am = rulesFromGroup(group(null), SUBJECTS, anyGrade);
    expect(am.length).toBeGreaterThan(0);
    expect(am.every((r) => r.part === 'general')).toBe(true);
    const both = rulesFromGroup(group(SPECIAL), SUBJECTS, anyGrade);
    expect(both.some((r) => r.part === 'special')).toBe(true);
  });

  it('keeps a line it cannot check as read as a note, with its sentence', () => {
    const rules = rulesFromGroup(group('• Gred A bagi matapelajaran ASTRONOMI.'), SUBJECTS, anyGrade);
    expect(rules.find((r) => r.part === 'special')).toMatchObject({ conditionType: 'note', officialText: 'Gred A bagi matapelajaran ASTRONOMI.' });
  });
});

describe('readSentence', () => {
  it('reads what a typed or pasted sentence checks', () => {
    expect(readSentence('DUA (2) Gred C dalam mana-mana matapelajaran yang belum dikira.', 'STPM', SUBJECTS, anyGrade)).toMatchObject({ type: 'min_credits', value: '2', grade: 'C' });
    expect(readSentence('Purata Nilai Gred Kumulatif (PNGK) 2.50.', null, SUBJECTS, anyGrade)).toMatchObject({ type: 'min_cgpa', value: '2.50' });
    expect(readSentence('Gred C bagi matapelajaran BAHASA MELAYU.', 'SPM', SUBJECTS, anyGrade)).toMatchObject({ type: 'min_grade', subjectId: 'bm', grade: 'C' });
  });

  it('reads a list written after a colon, as the editor shows it', () => {
    expect(readSentence('Mendapat sekurang-kurangnya Gred B dalam DUA (2) mata pelajaran di peringkat STPM: Physics; Chemistry', null, SUBJECTS, anyGrade)).toMatchObject({
      type: 'subjects_from_list',
      subjectIds: ['fiz-stpm', 'kim-stpm'],
      grade: 'B',
      count: '2',
    });
  });

  it('keeps conditions and anything else as text kinds', () => {
    expect(readSentence('Calon perlu lulus temu duga.', null, SUBJECTS, anyGrade)).toMatchObject({ type: 'declaration' });
    expect(readSentence('Memiliki Sijil Pelajaran Malaysia (SPM) dengan mendapat sekurang-kurangnya:-', 'SPM', SUBJECTS, anyGrade)).toMatchObject({ type: 'note' });
  });
});


describe('Syarat Khas patterns found in the imported ePanduan text', () => {
  const item = (text: string, section: string | null = null): Extract<TextBlock, { kind: 'item' }> => ({ kind: 'item', text, subjects: [], section });
  const yes = () => true;

  it('reads "any N subjects at a level" as credits at that level', () => {
    expect(suggestRules(item('Mendapat sekurang-kurangnya Gred B- dalam mana-mana DUA (2) mata pelajaran pada peringkat Matrikulasi / Asasi.'), [], yes)).toEqual({
      kind: 'rules',
      rules: [expect.objectContaining({ type: 'min_credits', grade: 'B-', value: '2', section: 'MATRIKULASI / ASASI' })],
    });
    const stpm = suggestRules(item('Mendapat sekurang-kurangnya Gred C dalam mana-mana SATU (1) mata pelajaran pada peringkat STPM.'), [], yes);
    expect(stpm).toEqual({ kind: 'rules', rules: [expect.objectContaining({ type: 'min_credits', grade: 'C', value: '1', section: 'STPM' })] });
  });

  it('keeps the heading as the level when there is one', () => {
    const r = suggestRules(item('Mendapat sekurang-kurangnya Gred B- dalam mana-mana DUA (2) mata pelajaran pada peringkat STPM.', 'STPM'), [], yes);
    expect(r.kind === 'rules' && r.rules[0]!.section).toBeUndefined();
  });

  it('leaves "not already counted" and "excluding" lines for the student to confirm', () => {
    expect(suggestRules(item('Mendapat sekurang-kurangnya Gred B dalam mana-mana SATU (1) mata pelajaran yang belum diambil kira pada peringkat Matrikulasi / Asasi.'), [], yes)).toEqual({ kind: 'text', type: 'declaration' });
    expect(suggestRules(item('Mendapat sekurang-kurangnya Gred B dalam mana-mana SATU (1) mata pelajaran pada peringkat STPM tidak termasuk mata pelajaran berikut: Pengajian Am'), [], yes)).toEqual({ kind: 'text', type: 'declaration' });
  });

  it('reads tests, descent, age, sports, music certificates and STAM as conditions to confirm', () => {
    for (const text of [
      'Melepasi tahap minimum ujian Malaysian Educators Selection Inventory (MEdSI) yang ditetapkan oleh Universiti Awam.',
      'Berketurunan Melayu, Anak Negeri Sabah, Anak Negeri Sarawak dan Orang Asli sahaja.',
      '(2) Pemohon hendaklah berusia 18 tahun dan ke atas semasa permohonan.',
      'Sijil The Associated Board of the Royal Schools of Music (ABRSM) sekurang-kurangnya Gred 5;',
      'Mendapat sekurang-kurangnya JAYYID JIDDAN pada peringkat STAM.',
      'Mempunyai daya penglihatan, pendengaran atau percakapan yang baik.',
    ]) {
      expect(suggestRules(item(text), [], yes)).toEqual({ kind: 'text', type: 'declaration' });
    }
  });

  it('keeps information about the programme as a note', () => {
    expect(suggestRules(item('Program 2u2i/3u1i'), [], yes)).toEqual({ kind: 'text', type: 'note' });
  });
});
