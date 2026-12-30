const DAY_MS = 24 * 60 * 60_000;
/** KPM opens applications for the next intake around the middle of the year, so both sources are looked at from 1 July. */
const FROM_MONTH = 7;

/** Year and month in Malaysia (UTC+8, no daylight saving). */
function malaysia(now: Date) {
  const d = new Date(now.getTime() + 8 * 60 * 60_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

/** The intake students should be reading about: from July, next year's. */
export function expectedSession(now: Date): string {
  const { year, month } = malaysia(now);
  return String(month >= FROM_MONTH ? year + 1 : year);
}

export const kvDue = (session: string, now: Date) => session < expectedSession(now);

/** The school packages are checked against KPM's circulars once after each 1 July. */
export function packagesDue(checkedAt: Date, now: Date): boolean {
  const { year, month } = malaysia(now);
  const from = new Date(`${month >= FROM_MONTH ? year : year - 1}-07-01T00:00:00+08:00`);
  return checkedAt < from;
}

/** Whether the service should read the portal by itself now: weekly while the new session is awaited, the next day after a failure. */
export function shouldRead(session: string, last: { status: string; startedAt: Date } | null, now: Date): boolean {
  if (!kvDue(session, now)) return false;
  if (!last) return true;
  return now.getTime() - last.startedAt.getTime() >= (last.status === 'failed' ? 1 : 7) * DAY_MS;
}
