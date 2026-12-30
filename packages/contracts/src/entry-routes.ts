import type { StudyLevel } from './dto.js';
import type { RecordQualification } from './grade-scales.js';

/**
 * Entry routes a programme publishes requirements for: who is applying, with which results.
 * Certificate holders (Sijil, SVM, SKM) and DVM/DKM holders have their own routes; for certificate
 * holders, programmes that publish none fall back to the SPM route (see routesFor).
 */
export const EntryRoutes = ['form3', 'spm', 'sijil', 'svm', 'skm', 'stpm', 'a_level', 'matrikulasi', 'diploma', 'dvm', 'dkm'] as const;
export type EntryRoute = (typeof EntryRoutes)[number];

export const isEntryRoute = (value: string): value is EntryRoute => (EntryRoutes as readonly string[]).includes(value);

/** The routes usually offered for a programme at this level, suggested first when an admin adds requirements. */
export const EntryRoutesByLevel: Record<StudyLevel, readonly EntryRoute[]> = {
  form4_stream: ['form3'],
  certificate: ['spm'],
  skills: ['spm', 'skm'],
  foundation: ['spm'],
  matriculation: ['spm'],
  stpm: ['spm'],
  // STPM, matriculation and foundation are at the diploma's own level: those students go on to a degree.
  diploma: ['spm', 'sijil', 'svm', 'skm'],
  degree: ['stpm', 'a_level', 'matrikulasi', 'diploma', 'dvm', 'dkm'],
};

/** Whose subjects a grade rule on this route can name: the route's own results, plus SPM after Form 5. */
export const RouteSubjectQualifications: Record<EntryRoute, readonly RecordQualification[]> = {
  form3: ['school'],
  spm: ['spm'],
  sijil: ['spm'],
  svm: ['spm'],
  skm: ['spm'],
  stpm: ['stpm', 'spm'],
  a_level: ['a_level', 'spm'],
  matrikulasi: ['matriculation', 'foundation', 'spm'],
  diploma: ['spm'],
  dvm: ['spm'],
  dkm: ['spm'],
};

/** Kinds of institution an admin can register. */
export const InstitutionTypes = [
  'public_university',
  'private_university',
  'polytechnic',
  'community_college',
  'mara_college',
  'matriculation_college',
  'vocational_college',
  'secondary_school',
  'skills_institute',
  'private_college',
] as const;
export type InstitutionType = (typeof InstitutionTypes)[number];

/**
 * The two institutions behind the choices after Form 3, outside ePanduan: KPM's schools (subject packages for Form 4
 * and 5) and Kolej Vokasional, one institution whose campuses are the colleges. "Tambah institusi" and the Form 4 data
 * use the same names, so neither adds a second one.
 */
export const AfterForm3Institutions = [
  { shortName: 'KPM', name: 'Sekolah Menengah KPM (Tingkatan 4 dan 5)', type: 'secondary_school' },
  { shortName: 'KV', name: 'Kolej Vokasional', type: 'vocational_college' },
] as const satisfies ReadonlyArray<{ shortName: string; name: string; type: InstitutionType }>;

/** Campuses one programme may list: a Kolej Vokasional course is taught at dozens of colleges. */
export const MAX_CAMPUSES = 100;

/** How a programme is studied: on campus, work-based (2U2I / 3U1I) or by distance learning. */
export const StudyModes = ['conventional', 'work_based', 'distance'] as const;
export type StudyMode = (typeof StudyModes)[number];

/** Malaysian states and federal territories, for an institution's location. */
export const MalaysianStates = [
  'Johor',
  'Kedah',
  'Kelantan',
  'Melaka',
  'Negeri Sembilan',
  'Pahang',
  'Perak',
  'Perlis',
  'Pulau Pinang',
  'Sabah',
  'Sarawak',
  'Selangor',
  'Terengganu',
  'WP Kuala Lumpur',
  'WP Labuan',
  'WP Putrajaya',
] as const;

/** Kinds of official source an institution publishes its programmes in (its website is a field of its own). */
export const InstitutionSourceKinds = ['programme_page', 'prospectus', 'epanduan', 'other'] as const;
export type InstitutionSourceKind = (typeof InstitutionSourceKinds)[number];

/** Universities take these students, but the official source lists no requirements for them: they ask the university. */
export const asksUniversity = (higherQualification: string | null | undefined): boolean => higherQualification === 'a_level';

/**
 * Which entry routes apply to a student, best match first. A programme can publish requirements
 * per route (after SPM, after STPM, after matriculation/foundation, after diploma, Form 3 streams).
 * SVM and SKM holders use their own route when the programme has one, then the closest general
 * route: SVM → certificate → SPM, SKM → SPM. DVM and DKM holders have no such fallback: the official
 * source lists which programmes take them, and a diploma route alone does not say so. Nor has A-Level: its subjects are not
 * STPM subjects, so checking it against STPM requirements told every A-Level student they do not qualify.
 */
export function routesFor(snapshot: { educationLevel: string | null; higherQualification?: string | null }): EntryRoute[] {
  switch (snapshot.educationLevel) {
    case 'form1_3':
      return ['form3'];
    case 'form4_5':
    case 'after_spm':
      return ['spm'];
    case 'after_certificate':
      switch (snapshot.higherQualification) {
        case 'svm':
          return ['svm', 'sijil', 'spm'];
        case 'skm':
          return ['skm', 'spm'];
        default:
          return ['sijil', 'spm'];
      }
    case 'after_preu':
      switch (snapshot.higherQualification) {
        case 'stpm':
          return ['stpm'];
        case 'a_level':
          return ['a_level'];
        case 'matriculation':
        case 'foundation':
          return ['matrikulasi'];
        case 'diploma':
          return ['diploma'];
        case 'dvm':
          return ['dvm'];
        case 'dkm':
          return ['dkm'];
        default:
          return [];
      }
    default:
      // No level chosen yet.
      return [];
  }
}
