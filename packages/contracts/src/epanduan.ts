/**
 * Institution codes on the JPT ePanduan site (online.mohe.gov.my/epanduan), as its "IPTA" filter lists them
 * (checked 27 Oct 2026). A programme code starts with its institution's code: UC6522001 is a UTeM programme.
 * Politeknik, Kolej Komuniti and MARA are one institution each, like their code: every college is a campus of its
 * programmes. `shortName` is the usual abbreviation.
 */
export const EpanduanInstitutions = [
  { code: 'UM', name: 'Universiti Malaya', shortName: 'UM' },
  { code: 'US', name: 'Universiti Sains Malaysia', shortName: 'USM' },
  { code: 'UK', name: 'Universiti Kebangsaan Malaysia', shortName: 'UKM' },
  { code: 'UP', name: 'Universiti Putra Malaysia', shortName: 'UPM' },
  { code: 'UT', name: 'Universiti Teknologi Malaysia', shortName: 'UTM' },
  { code: 'UY', name: 'Universiti Islam Antarabangsa Malaysia', shortName: 'UIAM' },
  { code: 'UW', name: 'Universiti Malaysia Sarawak', shortName: 'UNIMAS' },
  { code: 'UH', name: 'Universiti Malaysia Sabah', shortName: 'UMS' },
  { code: 'UQ', name: 'Universiti Sains Islam Malaysia', shortName: 'USIM' },
  { code: 'UE', name: 'Universiti Teknologi MARA', shortName: 'UiTM' },
  { code: 'UD', name: 'Universiti Sultan Zainal Abidin', shortName: 'UniSZA' },
  { code: 'UU', name: 'Universiti Utara Malaysia', shortName: 'UUM' },
  { code: 'UA', name: 'Universiti Pendidikan Sultan Idris', shortName: 'UPSI' },
  { code: 'UG', name: 'Universiti Malaysia Terengganu', shortName: 'UMT' },
  { code: 'UL', name: 'Universiti Malaysia Kelantan', shortName: 'UMK' },
  { code: 'UZ', name: 'Universiti Pertahanan Nasional Malaysia', shortName: 'UPNM' },
  { code: 'UB', name: 'Universiti Tun Hussein Onn Malaysia', shortName: 'UTHM' },
  { code: 'UC', name: 'Universiti Teknikal Malaysia Melaka', shortName: 'UTeM' },
  { code: 'UR', name: 'Universiti Malaysia Perlis', shortName: 'UniMAP' },
  { code: 'UJ', name: 'Universiti Malaysia Pahang Al-Sultan Abdullah', shortName: 'UMPSA' },
  { code: 'FB', name: 'Politeknik', shortName: 'Poli' },
  { code: 'FC', name: 'Kolej Komuniti', shortName: 'KK' },
  { code: 'OP', name: 'Kolej MARA', shortName: 'MARA' },
] as const;

export type EpanduanCode = (typeof EpanduanInstitutions)[number]['code'];
export const EPANDUAN_CODE_PATTERN = /^[A-Z]{2}$/;
/** Codes of one institution made of many colleges, each a campus of its programmes. */
export const ManyCollegeCodes = ['FB', 'FC', 'OP'] as const satisfies readonly EpanduanCode[];
export type ManyCollegeCode = (typeof ManyCollegeCodes)[number];
export const isManyCollegeCode = (code: string): code is ManyCollegeCode => (ManyCollegeCodes as readonly string[]).includes(code);

/** The candidate categories an ePanduan import reads, in order, as `jenprog:category` (same list as the content service). */
export const EpanduanCategories = ['spm:A', 'spm:B', 'stpm:S', 'stpm:A', 'stpm:V', 'stpm:M', 'stpm:N', 'stpm:P', 'stpm:T', 'stpm:G1', 'stpm:G2', 'stpm:E1', 'stpm:E2'] as const;
