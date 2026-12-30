import { isInstitutionName, everyLine, sameInBoth, keepsFacts, languageOf, translateProgrammeName, translateRequirement } from './rules.js';

describe('programme names', () => {
  it.each([
    ['Sarjana Muda Kejuruteraan Awam dengan Kepujian', 'Bachelor of Civil Engineering with Honours'],
    ['Ijazah Sarjana Muda Sains Komputer (Kepintaran Buatan) dengan Kepujian', 'Bachelor of Computer Science (Artificial Intelligence) with Honours'],
    ['Sarjana Muda Sains Kimia', 'Bachelor of Science in Chemistry'],
    ['Sarjana Muda Sastera Sejarah', 'Bachelor of Arts in History'],
    ['Sarjana Muda Sains dengan Pendidikan (Fizik) dengan Kepujian', 'Bachelor of Science with Education (Physics) with Honours'],
    ['Sarjana Muda Kejuruteraan Proses Kimia dengan Kepujian (MJIIT, UTM KL)', 'Bachelor of Chemical Process Engineering with Honours (MJIIT, UTM KL)'],
    ['Sarjana Muda Perubatan dan Sarjana Muda Pembedahan', 'Bachelor of Medicine and Bachelor of Surgery'],
    ['Diploma Kejuruteraan Elektrik', 'Diploma in Electrical Engineering'],
    ['Asasi Pengajian Islam dan Sains', 'Foundation in Islamic Studies and Science'],
    ['Aliran Sains Tulen', 'Pure Science Stream'],
  ])('%s', (bm, en) => expect(translateProgrammeName(bm)).toBe(en));

  it('never guesses a word it does not know', () => {
    expect(translateProgrammeName('Sarjana Muda Sains Perikanan dengan Kepujian')).toBeNull();
    expect(translateProgrammeName('Diploma Kejuruteraan Elektrik (Kereta Api)')).toBeNull();
    expect(translateProgrammeName('Program Khas')).toBeNull();
  });
});

describe('requirement sentences', () => {
  it.each([
    ['Mendapat sekurang-kurangnya PNGK 2.75 pada peringkat Matrikulasi / Asasi.', 'Obtain a CGPA of at least 2.75 at Matriculation / Foundation level.'],
    ['Gred C bagi matapelajaran BAHASA MELAYU / BAHASA MELAYU (KERTAS JULAI).', 'Grade C in Malay Language / Malay Language (July Paper).'],
    ['Mendapat sekurang-kurangnya Gred C dalam DUA (2) mata pelajaran di peringkat SPM: Matematik; Fizik / Kimia', 'Obtain at least Grade C in TWO (2) of these subjects at SPM level: Mathematics; Physics / Chemistry'],
    [
      'Mendapat sekurang-kurangnya Gred A- dalam SATU (1) mata pelajaran di peringkat DAN B+ dalam DUA (2) mata pelajaran di peringkat STPM: Biology; Chemistry',
      'Obtain at least Grade A- in ONE (1) subject AND B+ in TWO (2) subjects at STPM level, from: Biology; Chemistry',
    ],
    ['[Contoh] Lulus Bahasa Melayu.', '[Contoh] Pass in Malay Language.'],
    ['MATRIK / ASASI', 'MATRICULATION / FOUNDATION'],
    ['Calon yang memohon hendaklah tidak rabun warna. ATAU Program 2u2i', 'Applicants must not be colour blind. OR 2u2i programme'],
  ])('%s', (bm, en) => expect(translateRequirement(bm)).toBe(en));

  it('leaves a sentence alone when one subject is unknown, unless the subject table names it', () => {
    const bm = 'Mendapat sekurang-kurangnya Gred C dalam mata pelajaran Astronomi di peringkat SPM.';
    expect(translateRequirement(bm)).toBeNull();
    expect(translateRequirement(bm, new Map([['astronomi', 'Astronomy']]))).toBe('Obtain at least Grade C in Astronomy at SPM level.');
  });
});

describe('checks on the model', () => {
  const bm = 'Mendapat sekurang-kurangnya Gred B+ dalam DUA (2) kertas Ujian Kecergasan (UKJK) pada 2025.';
  it('accepts a translation that keeps numbers, grades and acronyms', () => {
    expect(keepsFacts(bm, 'Obtain at least Grade B+ in TWO (2) papers of the Fitness Test (UKJK) in 2025.')).toBe(true);
  });
  it.each([
    'Obtain at least Grade B in TWO (2) papers of the Fitness Test (UKJK) in 2025.',
    'Obtain at least Grade B+ in THREE (3) papers of the Fitness Test (UKJK) in 2025.',
    'Obtain at least Grade B+ in TWO (2) papers of the Fitness Test in 2025.',
    '',
  ])('refuses %s', (en) => expect(keepsFacts(bm, en)).toBe(false));
});

describe('texts in English', () => {
  it.each([
    ['Bachelor of Accounting with Honours', 'en'],
    ['Diploma in Nursing', 'en'],
    ['At least Grade C in Mathematics at SPM level.', 'en'],
    ['Sarjana Muda Teknologi Internet of Things (IoT) dengan Kepujian', 'ms'],
    ['Diploma E-Commerce', 'ms'],
  ] as const)('%s is %s', (text, language) => expect(languageOf(text)).toBe(language));

  it('keeps numbers and grades in both directions', () => {
    expect(keepsFacts('At least Grade C in Mathematics.', 'Sekurang-kurangnya Gred C dalam Matematik.', 'en')).toBe(true);
    expect(keepsFacts('At least Grade C in Mathematics.', 'Sekurang-kurangnya Gred B dalam Matematik.', 'en')).toBe(false);
  });
});

describe('keepsFacts on what a small model adds', () => {
  it('refuses another script and brackets of its own', () => {
    expect(keepsFacts('Calon mesti sihat tubuh badan.', 'Applicants must be healthy 身体健康.')).toBe(false);
    expect(keepsFacts('Pegawai HALAL', 'Staff [HALAL]')).toBe(false);
    expect(keepsFacts('Saintis [Perubatan]', 'Scientist [Medical]')).toBe(true);
  });
});

describe('lists and notes from ePanduan', () => {
  it('reads a long "not including" list', () => {
    expect(
      translateRequirement('Mendapat sekurang-kurangnya Gred B dalam SATU (1) mata pelajaran pada peringkat SPM tidak termasuk mata pelajaran berikut: Sinografi / Aural dan Teori Muzik / Seni Halus 3D / Lukisan'),
    ).toBe('Obtain at least Grade B in ONE (1) subject at SPM level, not including: Scenography / Aural and Music Theory / 3D Fine Art / Drawing');
  });
  it('reads a note line by line, and gives up when one line is unknown', () => {
    const note = 'Semua calon mesti disahkan sihat oleh Pegawai Perubatan Berdaftar dalam masa satu bulan daripada mengikuti program kejururawatan. Calon tidak dibenarkan mengikuti program kejururawatan jika mempunyai masalah kesihatan berikut:\n- HIV / AIDS\n- Epilepsi';
    expect(everyLine(note, translateRequirement)).toBe(
      'All candidates must be certified healthy by a registered medical officer within one month of joining the nursing programme. Candidates may not join the nursing programme if they have any of these health problems:\n- HIV / AIDS\n- Epilepsy',
    );
    expect(everyLine(`${note}\nJururawat di hospital`, translateRequirement)).toBeNull();
  });
  it('reads results in STAM', () => {
    expect(translateRequirement('Mendapat sekurang-kurangnya JAYYID JIDDAN dalam mana-mana DUA (2) mata pelajaran pada peringkat STAM.')).toBe('Obtain at least JAYYID JIDDAN in any TWO (2) subjects at STAM level.');
  });
});

describe('sameInBoth', () => {
  it('accepts names, not sentences the model gave back untranslated', () => {
    expect(sameInBoth('- Hepatitis B')).toBe(true);
    expect(sameInBoth('- HIV / AIDS')).toBe(true);
    expect(sameInBoth('Lulus dalam ujian')).toBe(false);
  });
});

describe('isInstitutionName', () => {
  it('knows a line that is only a name', () => {
    for (const x of ['Universiti Malaysia Perlis (UniMAP)', 'Universiti Malaysia Pahang Al-Sultan Abdullah (UMPSA)', "Politeknik Sultan Abdul Halim Mu'adzam Shah"]) expect(isInstitutionName(x)).toBe(true);
    for (const x of ['Universiti menetapkan yuran.', 'Agroteknologi: Politeknik Sandakan Sabah (PSS)', 'Politeknik']) expect(isInstitutionName(x)).toBe(false);
  });
});
