/**
 * Fields of study as a student thinks of them ("Sains Komputer", "Kejururawatan"), about forty in all: finer than the
 * nine broad fields, simpler than NEC codes. The roadmap plans towards one of these, never towards one university's
 * programme.
 *
 * The grouping is EduLaunch's own, not an official list: each programme falls into one field by its NEC code, and by
 * its name where the code is too coarse (NEC 0610 "ICT, not further defined" holds most computing degrees, from cyber
 * security to multimedia).
 */
export const StudyFieldGroups = ['computing', 'engineering', 'built', 'health', 'science', 'agriculture', 'business', 'social', 'education', 'arts', 'services'] as const;
export type StudyFieldGroup = (typeof StudyFieldGroups)[number];

export interface StudyField {
  key: string;
  group: StudyFieldGroup;
  ms: string;
  en: string;
  /** Everyday words students search with, in either language, besides the names. */
  words: string;
}

const field = (key: string, group: StudyFieldGroup, ms: string, en: string, words = ''): StudyField => ({ key, group, ms, en, words });

export const StudyFields: readonly StudyField[] = [
  field('computer_science', 'computing', 'Sains Komputer', 'Computer Science', 'pengaturcara programmer coding it komputer'),
  field('software_engineering', 'computing', 'Kejuruteraan Perisian', 'Software Engineering', 'aplikasi app developer pembangun coding'),
  field('information_technology', 'computing', 'Teknologi & Sistem Maklumat', 'Information Technology & Systems', 'it sistem maklumat'),
  field('data_ai', 'computing', 'Sains Data & Kecerdasan Buatan', 'Data Science & AI', 'ai data analisis robot'),
  field('cyber_networks', 'computing', 'Keselamatan Siber & Rangkaian', 'Cyber Security & Networks', 'hacker siber network'),
  field('multimedia_animation', 'computing', 'Multimedia, Animasi & Permainan', 'Multimedia, Animation & Games', 'game animasi video filem media kreatif'),

  field('civil_engineering', 'engineering', 'Kejuruteraan Awam', 'Civil Engineering', 'jurutera bangunan jambatan'),
  field('mechanical_engineering', 'engineering', 'Kejuruteraan Mekanikal', 'Mechanical Engineering', 'jurutera mesin'),
  field('electrical_electronic', 'engineering', 'Kejuruteraan Elektrik & Elektronik', 'Electrical & Electronic Engineering', 'jurutera mekatronik automasi robotik'),
  field('chemical_engineering', 'engineering', 'Kejuruteraan Kimia & Proses', 'Chemical & Process Engineering', 'jurutera petrokimia'),
  field('automotive_aerospace_marine', 'engineering', 'Automotif, Aeroangkasa & Marin', 'Automotive, Aerospace & Marine', 'kereta kapal terbang pesawat pilot'),
  field('manufacturing_materials', 'engineering', 'Pembuatan, Bahan & Sumber', 'Manufacturing, Materials & Resources', 'kilang industri petroleum mineral'),

  field('architecture_planning', 'built', 'Seni Bina & Perancangan', 'Architecture & Planning', 'arkitek landskap bandar'),
  field('construction_property', 'built', 'Pembinaan, Ukur & Harta Tanah', 'Construction, Surveying & Property', 'ukur bahan juruukur hartanah bangunan'),

  field('medicine', 'health', 'Perubatan', 'Medicine', 'doktor doctor hospital'),
  field('dentistry', 'health', 'Pergigian', 'Dentistry', 'doktor gigi dentist'),
  field('pharmacy', 'health', 'Farmasi', 'Pharmacy', 'ahli farmasi ubat'),
  field('nursing', 'health', 'Kejururawatan', 'Nursing', 'jururawat nurse misi'),
  field('allied_health', 'health', 'Sains Kesihatan', 'Health Sciences', 'fisioterapi pemakanan dietetik makmal optometri audiologi x-ray terapi'),
  field('veterinary', 'health', 'Veterinar & Kesihatan Haiwan', 'Veterinary & Animal Health', 'doktor haiwan vet'),

  field('biology_biotechnology', 'science', 'Biologi & Bioteknologi', 'Biology & Biotechnology', 'biokimia mikrobiologi genetik saintis'),
  field('chemistry', 'science', 'Kimia', 'Chemistry', 'ahli kimia makmal'),
  field('physics', 'science', 'Fizik & Sains Gunaan', 'Physics & Applied Science', 'ahli fizik tenaga'),
  field('mathematics_statistics', 'science', 'Matematik, Statistik & Aktuari', 'Mathematics, Statistics & Actuarial Science', 'aktuari actuary'),
  field('earth_environment', 'science', 'Alam Sekitar & Geosains', 'Environment & Earth Science', 'geologi marin'),
  field('food_science', 'science', 'Sains & Teknologi Makanan', 'Food Science & Technology', 'pemprosesan makanan'),

  field('agriculture_forestry_fisheries', 'agriculture', 'Pertanian, Perhutanan & Perikanan', 'Agriculture, Forestry & Fisheries', 'ladang tani akuakultur hortikultur'),

  field('accounting', 'business', 'Perakaunan', 'Accounting', 'akauntan audit cukai'),
  field('finance_banking', 'business', 'Kewangan & Perbankan', 'Finance & Banking', 'bank insurans pelaburan'),
  field('business_management', 'business', 'Perniagaan & Pengurusan', 'Business & Management', 'usahawan pentadbiran sumber manusia logistik'),
  field('marketing', 'business', 'Pemasaran', 'Marketing', 'jualan iklan'),
  field('economics', 'business', 'Ekonomi', 'Economics', 'ahli ekonomi'),

  field('law', 'social', 'Undang-undang', 'Law', 'peguam hakim lawyer syariah'),
  field('psychology_counselling', 'social', 'Psikologi, Kaunseling & Kerja Sosial', 'Psychology, Counselling & Social Work', 'kaunselor ahli psikologi'),
  field('communication_media', 'social', 'Komunikasi & Media', 'Communication & Media', 'wartawan penyiaran perhubungan awam'),
  field('information_management', 'social', 'Pengurusan Maklumat & Perpustakaan', 'Information & Library Management', 'pustakawan arkib'),
  field('politics_security', 'social', 'Politik, Hubungan Antarabangsa & Keselamatan', 'Politics, International Relations & Security', 'diplomat polis tentera'),
  field('social_humanities', 'social', 'Sains Sosial, Sejarah & Kemanusiaan', 'Social Science, History & Humanities', 'sosiologi geografi antropologi'),
  field('islamic_studies', 'social', 'Pengajian Islam', 'Islamic Studies', 'agama ustaz ustazah dakwah quran'),
  field('languages_linguistics', 'social', 'Bahasa & Kesusasteraan', 'Languages & Literature', 'penterjemah penulis inggeris arab'),

  field('education', 'education', 'Pendidikan & Perguruan', 'Education & Teaching', 'guru cikgu teacher prasekolah'),

  field('art_design_fashion', 'arts', 'Seni, Reka Bentuk & Fesyen', 'Art, Design & Fashion', 'pereka grafik seni halus tekstil'),
  field('music_performing', 'arts', 'Muzik & Seni Persembahan', 'Music & Performing Arts', 'penyanyi teater tari'),

  field('hospitality_culinary', 'services', 'Hotel & Kulinari', 'Hospitality & Culinary Arts', 'chef cef masak restoran'),
  field('tourism', 'services', 'Pelancongan & Rekreasi', 'Tourism & Recreation', 'pemandu pelancong acara'),
  field('sports', 'services', 'Sains Sukan', 'Sports Science', 'jurulatih atlet kecergasan'),
  field('safety_health_work', 'services', 'Keselamatan & Kesihatan Pekerjaan', 'Occupational Safety & Health', 'osha pegawai keselamatan'),
  field('transport_logistics', 'services', 'Pengangkutan & Logistik', 'Transport & Logistics', 'maritim nautika penghantaran'),
];

const BY_KEY = new Map(StudyFields.map((f) => [f.key, f]));
export const studyField = (key: string): StudyField | null => BY_KEY.get(key) ?? null;

/** Where the NEC code is too coarse, or an official code is plainly off: read from the name first. `nec` limits a rule to those codes. */
const NAME_RULES: ReadonlyArray<{ nec: RegExp; name: RegExp; key: string }> = [
  { nec: /^06/, name: /keselamatan|siber|cyber|rangkaian|network|jaminan maklumat/i, key: 'cyber_networks' },
  { nec: /^06/, name: /multimedia|media interaktif|informatik media|permainan|game|grafik/i, key: 'multimedia_animation' },
  { nec: /^06/, name: /sains data|data science|kejuruteraan data|kecerdasan buatan|kepintaran buatan|cerdas|sistem pintar|bioinformatik/i, key: 'data_ai' },
  { nec: /^06/, name: /perisian|software/i, key: 'software_engineering' },
  { nec: /^06/, name: /sains komputer/i, key: 'computer_science' },
  { nec: /^06/, name: /teknologi maklumat|sistem maklumat|pengkomputeran awan|internet/i, key: 'information_technology' },
  { nec: /^(02|03)/, name: /animasi|animation|permainan|sinematik|filem/i, key: 'multimedia_animation' },
  { nec: /^07(10|41|88)/, name: /aeroangkasa|automotif|marin|pesawat/i, key: 'automotive_aerospace_marine' },
  { nec: /^07(10|41|88)/, name: /elektrik|elektronik|mekatronik/i, key: 'electrical_electronic' },
  { nec: /^07(10|41|88)/, name: /mekanikal/i, key: 'mechanical_engineering' },
  { nec: /^07(10|41|88)/, name: /awam/i, key: 'civil_engineering' },
  { nec: /^07(10|41|88)/, name: /kimia/i, key: 'chemical_engineering' },
  { nec: /^073/, name: /ukur|harta tanah|pembinaan|bangunan|fasiliti/i, key: 'construction_property' },
  { nec: /^1032/, name: /harta tanah/i, key: 'construction_property' },
  { nec: /^0716/, name: /ukur bahan/i, key: 'construction_property' },
  { nec: /^0717/, name: /alam sekitar|eko/i, key: 'earth_environment' },
  { nec: /^0530/, name: /matematik/i, key: 'mathematics_statistics' },
  { nec: /^0530/, name: /marin/i, key: 'earth_environment' },
  { nec: /^031/, name: /perakaunan/i, key: 'accounting' },
  // Assistants are trained beside the profession, not into it.
  { nec: /^091/, name: /pembantu/i, key: 'allied_health' },
  { nec: /^0912/, name: /kejururawatan/i, key: 'nursing' },
  { nec: /^0912/, name: /audiologi|pertuturan|optometri|pengimejan|fisioterapi|makmal|bioperubatan|sains perubatan/i, key: 'allied_health' },
  { nec: /^0722/, name: /perhutanan|perkayuan/i, key: 'agriculture_forestry_fisheries' },
  { nec: /^0(220|200|230)/, name: /bahasa|linguistik/i, key: 'languages_linguistics' },
  { nec: /^0[23]/, name: /politik/i, key: 'politics_security' },
  { nec: /^041/, name: /logistik|pengangkutan|maritim/i, key: 'transport_logistics' },
  { nec: /^041/, name: /pelancongan/i, key: 'tourism' },
  { nec: /^0414/, name: /ekonomi$/i, key: 'economics' },
  { nec: /^054/, name: /kewangan$/i, key: 'finance_banking' },
];

/** The field of each NEC code; the longest listed prefix wins. */
const BY_NEC: Record<string, string> = {
  '01': 'education',
  '0200': 'social_humanities', '0210': 'art_design_fashion', '0211': 'multimedia_animation', '0212': 'art_design_fashion', '0213': 'art_design_fashion', '0214': 'art_design_fashion', '0215': 'music_performing', '0216': 'multimedia_animation', '0219': 'art_design_fashion',
  '0221': 'islamic_studies', '0224': 'islamic_studies', '022': 'social_humanities', '023': 'languages_linguistics', '02': 'social_humanities',
  '0311': 'economics', '0312': 'politics_security', '0313': 'psychology_counselling', '031': 'social_humanities', '0322': 'information_management', '032': 'communication_media', '03': 'social_humanities',
  '0411': 'accounting', '0412': 'finance_banking', '0413': 'finance_banking', '0415': 'marketing', '041': 'business_management', '042': 'law', '04': 'business_management',
  '051': 'biology_biotechnology', '052': 'earth_environment', '0531': 'chemistry', '0532': 'earth_environment', '053': 'physics', '054': 'mathematics_statistics', '0588': 'physics',
  '0611': 'information_technology', '0612': 'software_engineering', '0614': 'information_technology', '0688': 'multimedia_animation', '06': 'computer_science',
  '0711': 'chemical_engineering', '0712': 'electrical_electronic', '0713': 'electrical_electronic', '0714': 'mechanical_engineering', '0715': 'automotive_aerospace_marine', '0716': 'civil_engineering', '0717': 'safety_health_work',
  '0721': 'food_science', '0723': 'art_design_fashion', '0730': 'architecture_planning', '0731': 'architecture_planning', '0732': 'architecture_planning', '073': 'construction_property', '07': 'manufacturing_materials',
  '084': 'veterinary', '08': 'agriculture_forestry_fisheries',
  '0911': 'dentistry', '0912': 'medicine', '0913': 'nursing', '0916': 'pharmacy', '0923': 'psychology_counselling', '092': 'psychology_counselling', '09': 'allied_health',
  '1013': 'hospitality_culinary', '1014': 'sports', '1015': 'tourism', '102': 'safety_health_work', '103': 'politics_security', '104': 'transport_logistics',
};

/** The field a programme belongs to; null for general programmes (Asasi Sains, NEC 0011) and codes no field covers. */
export function studyFieldOf(programme: { name: string; necCode: string | null }): string | null {
  const nec = programme.necCode;
  if (!nec || nec.startsWith('00') || /^Diploma Sains$/i.test(programme.name)) return null;
  const named = NAME_RULES.find((r) => r.nec.test(nec) && r.name.test(programme.name));
  if (named) return named.key;
  for (let length = 4; length >= 2; length--) {
    const key = BY_NEC[nec.slice(0, length)];
    if (key) return key;
  }
  return null;
}
