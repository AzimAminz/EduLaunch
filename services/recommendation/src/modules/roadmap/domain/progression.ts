/**
 * How study progresses in Malaysia, as rules. The roadmap walks this table, so a step that is not here can never be
 * drawn: a foundation, matriculation or STPM leads to a degree and to nothing else, and work comes only after a
 * qualification that employers take on its own.
 */
export const Qualifications = [
  'lower_secondary', 'upper_secondary', 'vocational_college', 'spm', 'igcse', 'o_level',
  'svm', 'certificate', 'skm',
  'foundation', 'matriculation', 'stpm', 'a_level', 'ib', 'stam',
  'diploma', 'dvm', 'dkm',
  'degree',
] as const;
export type Qualification = (typeof Qualifications)[number];

/** Where each qualification can go next. A route skips nothing: SPM to a degree always passes one of these. */
export const PROGRESSES_TO: Record<Qualification, readonly Qualification[]> = {
  lower_secondary: ['upper_secondary', 'vocational_college'],
  upper_secondary: ['spm'],
  vocational_college: ['svm'],
  spm: ['foundation', 'matriculation', 'stpm', 'diploma', 'certificate', 'skm'],
  // Equivalent to SPM only once the equivalence is confirmed; matriculation (KPM) and STPM are for SPM candidates.
  igcse: ['foundation', 'diploma'],
  o_level: ['foundation', 'diploma'],
  svm: ['dvm', 'diploma'],
  certificate: ['diploma'],
  skm: ['dkm', 'diploma'],
  foundation: ['degree'],
  matriculation: ['degree'],
  stpm: ['degree'],
  a_level: ['degree'],
  ib: ['degree'],
  stam: ['degree'],
  diploma: ['degree'],
  dvm: ['degree'],
  dkm: ['degree'],
  degree: [],
};

/** Qualifications employers take on their own. The others only prepare for the next one. */
const WORK_READY: ReadonlySet<Qualification> = new Set(['svm', 'certificate', 'skm', 'diploma', 'dvm', 'dkm', 'degree']);
export const leadsToWork = (q: Qualification): boolean => WORK_READY.has(q);

export const canProgress = (from: Qualification, to: Qualification): boolean => PROGRESSES_TO[from].includes(to);

/** The entry route (as requirements are published) of a student who holds this qualification and applies for the next. */
export const ENTRY_ROUTE: Partial<Record<Qualification, string>> = {
  spm: 'spm', certificate: 'sijil', svm: 'svm', skm: 'skm',
  foundation: 'matrikulasi', matriculation: 'matrikulasi', stpm: 'stpm', a_level: 'a_level',
  diploma: 'diploma', dvm: 'dvm', dkm: 'dkm',
};

/**
 * Qualifications a student can look at although EduLaunch holds no verified requirements for them. The roadmap shows
 * the usual next step and says it must be checked; it never works out eligibility.
 */
export const UnverifiedQualifications = ['igcse', 'o_level', 'ib', 'stam'] as const;
export type UnverifiedQualification = (typeof UnverifiedQualifications)[number];

/**
 * Every way from `start` to a degree, or to a qualification that leads to work, without repeating one. `allowed`
 * drops a step the field has no evidence for (no diploma in Medicine, no DKM entry to its degrees).
 */
export function walk(start: Qualification, allowed: (from: Qualification, to: Qualification) => boolean): Qualification[][] {
  const out: Qualification[][] = [];
  const visit = (path: Qualification[]) => {
    const here = path[path.length - 1]!;
    const next = PROGRESSES_TO[here].filter((q) => !path.includes(q) && allowed(here, q));
    if (!next.length) {
      if (path.length > 1 && leadsToWork(here)) out.push(path);
      return;
    }
    for (const q of next) visit([...path, q]);
  };
  visit([start]);
  return out;
}
