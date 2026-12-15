/** Rules for announcing exam results: which announcements are due, and what an admin may enter. */

export const RESULT_EXAMS = ['spm', 'stpm', 'matriculation'] as const;
export type ResultExam = (typeof RESULT_EXAMS)[number];

/** Today's date in Malaysia (UTC+8, no daylight saving) as YYYY-MM-DD: results come out on a Malaysian date. */
export function malaysiaToday(now: Date): string {
  return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** An announcement is sent once, on or after its release date. */
export function isDue(release: { releaseDate: string; sentAt: Date | null }, today: string): boolean {
  return release.sentAt === null && release.releaseDate <= today;
}

/** Why an announcement cannot be saved, or null. The source must be an official https page. */
export function invalidAnnouncement(a: { examYear: number; releaseDate: string; sourceUrl: string }, today: string): string | null {
  let url: URL;
  try {
    url = new URL(a.sourceUrl);
  } catch {
    return 'source_url';
  }
  if (url.protocol !== 'https:') return 'source_url';
  const thisYear = Number(today.slice(0, 4));
  if (a.examYear < thisYear - 2 || a.examYear > thisYear + 1) return 'exam_year';
  // Results come out after the exam year ends: the same year at the earliest, two years later at the latest.
  const releaseYear = Number(a.releaseDate.slice(0, 4));
  if (releaseYear < a.examYear || releaseYear > a.examYear + 2) return 'release_date';
  return null;
}
