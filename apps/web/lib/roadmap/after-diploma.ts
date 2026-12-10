/**
 * After a diploma (Diploma, DVM or DKM) a student can start working, continue to a degree, or work first and continue
 * later. Each branch is built only from data we hold: the careers MASCO 2020 links to the diploma's NEC field (with
 * KESUMA's starting-salary guide), and the degree programmes the student can reach from their recommendations.
 */
export const DIPLOMA_QUALIFICATIONS = ['diploma', 'dvm', 'dkm'] as const;

export const isDiplomaHolder = (level: string | null, higherQualification: string | null) =>
  level === 'after_preu' && (DIPLOMA_QUALIFICATIONS as readonly string[]).includes(higherQualification ?? '');

interface RecordLike {
  id: string;
  qualification: string;
  kind: string;
  examYear: number | null;
  necCode: string | null;
  programmeName: string | null;
  status: string;
}

/** The student's diploma result: confirmed before draft, newest year first. */
export function diplomaRecord<R extends RecordLike>(records: R[]): R | null {
  const own = records.filter((r) => r.kind === 'actual' && (DIPLOMA_QUALIFICATIONS as readonly string[]).includes(r.qualification));
  own.sort((a, b) => Number(b.status === 'confirmed') - Number(a.status === 'confirmed') || (b.examYear ?? 0) - (a.examYear ?? 0));
  return own[0] ?? null;
}

interface RecommendationLike {
  eligibility: 'eligible' | 'almost' | 'not_yet';
  score: number;
  details: { studyLevel: string; continuity: { score: number } | null };
}

/** Degree programmes the student can enter or almost enter: eligible first, then those that continue the diploma best. */
export function degreeOptions<R extends RecommendationLike>(items: R[]): R[] {
  return items
    .filter((i) => i.details.studyLevel === 'degree' && i.eligibility !== 'not_yet')
    .sort((a, b) => Number(b.eligibility === 'eligible') - Number(a.eligibility === 'eligible') || (b.details.continuity?.score ?? 0) - (a.details.continuity?.score ?? 0) || b.score - a.score);
}

interface GroupLike {
  code: string;
  salaries: Array<{ qualification: string; amount: number }>;
}

/** KESUMA's starting salary for one qualification line ("Diploma" or "Ijazah"), when it lists one. */
export function salaryFor(group: GroupLike, line: 'diploma' | 'degree'): number | null {
  const test = line === 'diploma' ? /diploma/i : /ijazah|degree/i;
  return group.salaries.find((s) => test.test(s.qualification))?.amount ?? null;
}

/**
 * The lowest and highest starting salary among the field's careers for one qualification line, so the student can
 * compare starting now with a diploma and after a degree. Null when KESUMA lists none for the field.
 */
export function salaryRange(groups: GroupLike[], line: 'diploma' | 'degree'): { min: number; max: number } | null {
  const amounts = groups.map((g) => salaryFor(g, line)).filter((a): a is number => a !== null);
  return amounts.length ? { min: Math.min(...amounts), max: Math.max(...amounts) } : null;
}

/** Careers to start with a diploma: those KESUMA gives a diploma starting salary for; all of them when it lists none. */
export function diplomaCareers<G extends GroupLike>(groups: G[]): G[] {
  const withPay = groups.filter((g) => salaryFor(g, 'diploma') !== null);
  return withPay.length ? withPay : groups;
}

/**
 * Starting now against after a degree, on the same careers only (those KESUMA lists both salaries for), so the two
 * ranges are comparable. Null when no career has both.
 */
export function payCompared(groups: GroupLike[]): { diploma: { min: number; max: number }; degree: { min: number; max: number } } | null {
  const both = groups.filter((g) => salaryFor(g, 'diploma') !== null && salaryFor(g, 'degree') !== null);
  const diploma = salaryRange(both, 'diploma');
  const degree = salaryRange(both, 'degree');
  return diploma && degree ? { diploma, degree } : null;
}
