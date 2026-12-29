import { seedId } from '../seed-id.js';
import type { RuleDraft } from './plan.js';
import { wording } from './kv-snapshot.js';

/**
 * The conditions these rules were written from (syarat_kv.cfm, session 2027), without the year. When the page says
 * anything else the loader writes no requirement: the rules below must be read against the new page first.
 */
const GENERAL =
  'SYARAT UMUM i. Pemohon adalah Warganegara Malaysia. ii. Tingkatan 3 pada tahun ####. iii. Mendaftar dalam Modul Pengurusan Murid. iv. WAJIB menduduki Pentaksiran Kemasukan Sekolah Khusus (PKSK). v. Mempunyai pelaporan Pentaksiran Bilik Darjah (PBD), Pentaksiran Aktiviti Jasmani, Sukan dan Kokurikulum (PAJSK) dan Pentaksiran Psikometrik (PPsi). vi. Sihat tubuh badan dan kesihatan mental. vii. Tiada sebarang kecederaan/sejarah penyakit yang menghadkan, membataskan dan menyukarkan pelaksanaan kerja praktikal dan amali. viii. TIDAK rabun warna/buta warna. x. Berminat dengan program dipohon.';
export const KNOWN_CONDITIONS = `${GENERAL} SYARAT KHUSUS Murid memperoleh sekurang-kurangnya Tahap Penguasaan 3 Pentaksiran Bilik Darjah (PBD) bagi mata pelajaran berikut iaitu: i. Bahasa Melayu ii. Bahasa Inggeris iii. Matematik iv. Sains v. Reka Bentuk dan Teknologi/Asas Sains Komputer PROGRAM KEMAHIRAN / APPRENTICESHIP ${GENERAL} SYARAT KHUSUS Murid menguasai 3M (membaca, menulis dan mengira).`;

export const conditionsKnown = (conditions: string) => wording(conditions) === KNOWN_CONDITIONS;

const general = (conditions: string): RuleDraft[] =>
  [
    'Pemohon adalah Warganegara Malaysia.',
    /Tingkatan 3 pada tahun 20\d\d\./.exec(conditions)![0],
    'Mendaftar dalam Modul Pengurusan Murid.',
    'WAJIB menduduki Pentaksiran Kemasukan Sekolah Khusus (PKSK).',
    'Mempunyai pelaporan Pentaksiran Bilik Darjah (PBD), Pentaksiran Aktiviti Jasmani, Sukan dan Kokurikulum (PAJSK) dan Pentaksiran Psikometrik (PPsi).',
    'Sihat tubuh badan dan kesihatan mental.',
    'Tiada sebarang kecederaan/sejarah penyakit yang menghadkan, membataskan dan menyukarkan pelaksanaan kerja praktikal dan amali.',
    'TIDAK rabun warna/buta warna.',
    'Berminat dengan program dipohon.',
  ].map((officialText) => ({ conditionType: 'declaration', part: 'general', officialText }));

/** One group per subject; Reka Bentuk dan Teknologi and Asas Sains Komputer are alternatives (a pupil takes one). */
const SUBJECTS: Array<Array<{ key: string; name: string }>> = [
  [{ key: 'sch-bm', name: 'Bahasa Melayu' }],
  [{ key: 'sch-bi', name: 'Bahasa Inggeris' }],
  [{ key: 'sch-math', name: 'Matematik' }],
  [{ key: 'sch-science', name: 'Sains' }],
  [
    { key: 'sch-rbt', name: 'Reka Bentuk dan Teknologi' },
    { key: 'sch-computing', name: 'Asas Sains Komputer' },
  ],
];

/** Program Sijil (SVM) asks for TP3 in five subjects; Program Kemahiran for the 3M only. Both share the general conditions. */
export function kvRules(kind: 'sijil' | 'kemahiran', conditions: string): RuleDraft[][] {
  const special: RuleDraft[][] =
    kind === 'kemahiran'
      ? [[{ conditionType: 'declaration', part: 'special', officialText: 'Murid menguasai 3M (membaca, menulis dan mengira).' }]]
      : SUBJECTS.map((group) =>
          group.map((s) => ({
            conditionType: 'min_grade',
            part: 'special',
            subjectId: seedId(`subject:${s.key}`),
            minGrade: 'TP3',
            officialText: `Murid memperoleh sekurang-kurangnya Tahap Penguasaan 3 Pentaksiran Bilik Darjah (PBD) bagi mata pelajaran ${s.name}.`,
          })),
        );
  return [...general(conditions).map((r) => [r]), ...special];
}
