import { seedId } from '../seed-id.js';
import type { RuleDraft } from './plan.js';
import { PACKAGES_URL, STEM_CRITERIA_URL } from './sources.js';

/**
 * The subject packages every KPM school chooses from in Form 4 and 5 (SPI Bil. 6/2019, Lampiran 2 and 3) and how
 * pupils are chosen for the STEM ones (Surat Siaran Bil. 1/2021, Lampiran 1). Which package a school offers is the
 * school's to decide. KPM changes these by circular, not every year: when a new one comes out, edit this file.
 */
export interface SchoolPackage {
  key: string;
  name: string;
  fields: string[];
  isStem: boolean;
  note: string;
  sourceUrl: string;
  rules: RuleDraft[][];
}

const CORE = 'Teras: Bahasa Melayu, Bahasa Inggeris, Matematik, Sains, Sejarah, Pendidikan Islam atau Pendidikan Moral.';
const CORE_NO_SCIENCE = 'Teras: Bahasa Melayu, Bahasa Inggeris, Matematik, Sejarah, Pendidikan Islam atau Pendidikan Moral. Teras Sains dikecualikan kerana pakej ini mengambil sekurang-kurangnya dua sains tulen.';
const COMPULSORY = 'Wajib: Pendidikan Jasmani dan Pendidikan Kesihatan.';
const LIMIT = 'Maksimum lima elektif. Pilihan bergantung pada mata pelajaran yang ditawarkan oleh sekolah.';
const APPLIED =
  'Sains Tambahan, Grafik Komunikasi Teknikal, Asas Kelestarian, Pertanian, Sains Rumah Tangga, Reka Cipta, Sains Komputer, Sains Sukan. Di Sekolah Menengah Teknik sahaja: Pengajian Kejuruteraan Awam, Pengajian Kejuruteraan Mekanikal, Pengajian Kejuruteraan Elektrik dan Elektronik, Lukisan Kejuruteraan';
const VOCATIONAL =
  'Pembinaan Domestik, Pembuatan Perabot, Produksi Reka Tanda, Menservis Peralatan Elektrik Domestik, Rekaan dan Jahitan Pakaian, Katering dan Penyajian, Landskap dan Nurseri, Tanaman Makanan, Reka Bentuk Grafik Digital, Produksi Multimedia, Pemprosesan Makanan, Akuakultur dan Haiwan Rekreasi, Pendawaian Domestik, Menservis Automobil, Gerontologi Asas dan Geriatik, Penjagaan Muka dan Penggayaan Rambut, Asuhan dan Pendidikan Awal Kanak-Kanak, Hiasan Dalaman, Kerja Paip Domestik, Kimpalan Arka dan Gas, Menservis Motosikal, Menservis Peralatan Penyejukan dan Penyamanan Udara';

const note = (core: string, elective: string) => [core, COMPULSORY, elective, LIMIT].join('\n\n');

const INTEREST: RuleDraft = { conditionType: 'declaration', part: 'general', officialText: 'Kecenderungan dan minat murid sendiri terhadap bidang STEM.' };
/** The letter sets the criteria for one school year; schools still use them as a guide, so students are told so. */
const GUIDE: RuleDraft = {
  conditionType: 'note',
  part: 'general',
  officialText: 'Kriteria ini daripada Surat Siaran KPM Bil. 1 Tahun 2021 untuk sesi 2021 dan digunakan sebagai panduan. Sekolah turut melihat laporan Pentaksiran Psikometrik (PPsi) dan pertimbangan profesional guru. Semak kriteria semasa dengan sekolah anda.',
};

/** A school exam grade and a Tahap Penguasaan, both in Sains and in Matematik. */
const scienceAndMaths = (grade: string, level: number): RuleDraft[][] =>
  [
    { key: 'sch-science', name: 'Sains' },
    { key: 'sch-math', name: 'Matematik' },
  ].flatMap((s) => [
    [{ conditionType: 'min_grade', part: 'special', section: 'Peperiksaan sekolah', subjectId: seedId(`subject:${s.key}`), minGrade: grade, officialText: `Sekurang-kurangnya Gred ${grade} dalam mata pelajaran ${s.name}.` }],
    [{ conditionType: 'min_grade', part: 'special', section: 'PBD Tingkatan 3', subjectId: seedId(`subject:${s.key}`), minGrade: `TP${level}`, officialText: `Sekurang-kurangnya Tahap Penguasaan ${level} dalam mata pelajaran ${s.name}.` }],
  ]);

export const schoolPackages: SchoolPackage[] = [
  {
    key: 'stem-a',
    name: 'Pakej STEM A (Sains Tulen)',
    fields: ['pure-science', 'health', 'engineering', 'computing'],
    isStem: true,
    note: note(CORE_NO_SCIENCE, 'Elektif: semua mata pelajaran sains tulen, iaitu Fizik, Kimia dan Biologi, serta Matematik Tambahan.'),
    sourceUrl: STEM_CRITERIA_URL,
    rules: [[INTEREST], [GUIDE], ...scienceAndMaths('C', 4)],
  },
  {
    key: 'stem-b',
    name: 'Pakej STEM B (Dua Sains Tulen dan Elektif)',
    fields: ['pure-science', 'engineering', 'computing'],
    isStem: true,
    note: note(
      CORE_NO_SCIENCE,
      `Elektif: mana-mana dua daripada Fizik, Kimia dan Biologi, Matematik Tambahan, dan sekurang-kurangnya satu elektif STEM sains gunaan dan teknologi atau satu elektif bukan STEM. Elektif sains gunaan dan teknologi: ${APPLIED}. Sains Tambahan tidak boleh diambil bersama sains tulen.`,
    ),
    sourceUrl: STEM_CRITERIA_URL,
    rules: [[INTEREST], [GUIDE], ...scienceAndMaths('C', 4)],
  },
  {
    key: 'stem-c1',
    name: 'Pakej STEM C1 (Sains Gunaan dan Teknologi)',
    fields: ['computing', 'engineering', 'design'],
    isStem: true,
    note: note(CORE, `Elektif: sekurang-kurangnya dua elektif STEM sains gunaan dan teknologi: ${APPLIED}.`),
    sourceUrl: STEM_CRITERIA_URL,
    rules: [[INTEREST], [GUIDE], ...scienceAndMaths('D', 3)],
  },
  {
    key: 'stem-c2',
    name: 'Pakej STEM C2 (Mata Pelajaran Vokasional)',
    fields: ['technical', 'design'],
    isStem: true,
    note: note(CORE, `Elektif: mana-mana satu Mata Pelajaran Vokasional (MPV): ${VOCATIONAL}.`),
    sourceUrl: STEM_CRITERIA_URL,
    rules: [[{ conditionType: 'declaration', part: 'special', officialText: 'Mana-mana murid yang memohon dan berminat untuk belajar dalam bidang vokasional berdasarkan pertimbangan profesional guru.' }], [GUIDE]],
  },
  {
    key: 'sastera-kemanusiaan',
    name: 'Pakej Sastera dan Kemanusiaan',
    fields: ['social', 'business', 'education', 'design'],
    isStem: false,
    note: note(
      CORE,
      'Elektif: gabungan daripada kumpulan Bahasa, Pengajian Islam, serta Kemanusiaan dan Sastera Ikhtisas, dan boleh ditambah satu elektif STEM selain MPV. Kemanusiaan dan Sastera Ikhtisas: Prinsip Perakaunan, Ekonomi, Perniagaan, Pendidikan Seni Visual, Pendidikan Muzik, Geografi, Kesusasteraan Melayu Komunikatif, Kesusasteraan Inggeris, Kesusasteraan Cina, Kesusasteraan Tamil. Teras Pendidikan Islam dikecualikan bagi gabungan elektif Pengajian Islam tertentu.',
    ),
    sourceUrl: PACKAGES_URL,
    rules: [
      [{ conditionType: 'declaration', part: 'special', officialText: 'Pemilihan mata pelajaran tersebut bergantung kepada kesediaan sekolah untuk menawarkan.' }],
      [{ conditionType: 'note', part: 'general', officialText: 'SPI KPM Bil. 6 Tahun 2019 tidak menetapkan gred minimum untuk pakej ini. Semak syarat sekolah anda.' }],
    ],
  },
];
