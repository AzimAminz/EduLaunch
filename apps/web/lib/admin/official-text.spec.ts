import { tidyCareer, tidyNote, tidyOfficialText } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';

const HEAD = 'Mendapat sekurang-kurangnya Gred B dalam SATU (1) mata pelajaran pada peringkat SPM tidak termasuk mata pelajaran berikut:';

describe('tidyOfficialText', () => {
  it('names each subject once when the source repeats its list and cuts it', () => {
    const round = 'Sinografi / Aural Dan Teori Muzik / Seni Halus 3d / Lukisan';
    expect(tidyOfficialText(`${HEAD} ${round} / ${round} / Sinografi /`)).toBe(`${HEAD} Sinografi / Aural dan Teori Muzik / Seni Halus 3D / Lukisan`);
    expect(tidyOfficialText(`${HEAD} ${round} / Sinografi / Aur`)).toBe(`${HEAD} Sinografi / Aural dan Teori Muzik / Seni Halus 3D / Lukisan`);
  });
  it('keeps a short last name that is a subject of its own', () => {
    const text = 'Gred C dalam SATU (1) mata pelajaran berikut: Sains Tambahan / Fizik / Sains';
    expect(tidyOfficialText(text)).toBe(text);
  });
  it('keeps the groups of a list apart', () => {
    const text = 'Gred C dalam DUA (2) mata pelajaran berikut: Fizik; Fizik / Kimia';
    expect(tidyOfficialText(text)).toBe(text);
  });
  it('repairs spacing', () => {
    expect(tidyOfficialText('Calon tidak mempunyai ketidakupayaan seperti berikut( buta/ pekak/ bisu) yang  menyukarkan kerja amali .')).toBe(
      'Calon tidak mempunyai ketidakupayaan seperti berikut (buta / pekak / bisu) yang menyukarkan kerja amali.',
    );
  });
  it.each(['Lulus ujian dan/atau temu duga.', 'Mendapat sekurang-kurangnya PNGK 3.50 pada peringkat STPM.', 'Gred B ATAU Gred C', 'SPM'])('leaves "%s" alone', (text) => expect(tidyOfficialText(text)).toBe(text));
});

describe('tidyNote', () => {
  it('puts bullets and listed conditions on their own lines', () => {
    expect(tidyNote('• Calon tidak rabun. • Calon sihat.')).toBe('• Calon tidak rabun.\n• Calon sihat.');
    expect(tidyNote('Masalah kesihatan berikut: - HIV / AIDS - Hepatitis B - Epilepsi Calon tidak mempunyai ketidakupayaan.\n\nJururawat')).toBe(
      'Masalah kesihatan berikut:\n- HIV / AIDS\n- Hepatitis B\n- Epilepsi\nCalon tidak mempunyai ketidakupayaan.\n\nJururawat',
    );
  });
  it('puts capitals in sentence case and keeps short names', () => {
    expect(tidyNote('PENYELIDIK SAINS - FRIM, MPOB,SAINTIS GIS DI MALAYSIA. JURUTERA AI')).toBe('Penyelidik sains - FRIM, MPOB, saintis GIS di Malaysia. Jurutera AI');
  });
});

describe('tidyCareer', () => {
  it.each([
    ['• Penulis /Penyunting Bahasa', 'Penulis / Penyunting Bahasa'],
    ['Cad specialist / 3d modelling designer', 'CAD specialist / 3D modelling designer'],
    ['tutor', 'Tutor'],
    ['etc.)', ''],
    ['Jurutera minyak & gas (mechanical / integrity)', 'Jurutera minyak & gas (mechanical / integrity)'],
  ])('%s', (from, to) => expect(tidyCareer(from)).toBe(to));
});

it('changes nothing the second time', () => {
  for (const x of [`${HEAD} A B / C D / A B / C`, 'X berikut: - A b - C d - E f', '• Calon sihat. • Calon tidak rabun.\n\nPereka', 'Usul Al- islamiyyah', 'AHLI FARMASI, PEGAWAI (PTD).']) {
    expect(tidyOfficialText(tidyOfficialText(x))).toBe(tidyOfficialText(x));
    expect(tidyNote(tidyNote(x))).toBe(tidyNote(x));
  }
});
