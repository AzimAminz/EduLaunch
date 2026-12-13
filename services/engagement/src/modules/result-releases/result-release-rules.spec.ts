import { describe, expect, it } from 'vitest';
import { invalidAnnouncement, isDue, malaysiaToday } from './result-release-rules.js';

describe('malaysiaToday', () => {
  it('is the Malaysian date, 8 hours ahead of UTC', () => {
    expect(malaysiaToday(new Date('2026-03-04T15:59:00Z'))).toBe('2026-03-04');
    expect(malaysiaToday(new Date('2026-03-04T16:00:00Z'))).toBe('2026-03-05');
  });
});

describe('isDue', () => {
  it('is due from the release date until it has been sent', () => {
    expect(isDue({ releaseDate: '2026-03-05', sentAt: null }, '2026-03-04')).toBe(false);
    expect(isDue({ releaseDate: '2026-03-05', sentAt: null }, '2026-03-05')).toBe(true);
    expect(isDue({ releaseDate: '2026-03-05', sentAt: null }, '2026-03-09')).toBe(true);
    expect(isDue({ releaseDate: '2026-03-05', sentAt: new Date() }, '2026-03-09')).toBe(false);
  });
});

describe('invalidAnnouncement', () => {
  const ok = { examYear: 2026, releaseDate: '2027-03-10', sourceUrl: 'https://www.moe.gov.my/pengumuman' };
  it('accepts an https source and a release date in the year after the exam', () => {
    expect(invalidAnnouncement(ok, '2026-12-13')).toBeNull();
  });
  it('rejects a source that is not an https address', () => {
    expect(invalidAnnouncement({ ...ok, sourceUrl: 'http://www.moe.gov.my' }, '2026-12-13')).toBe('source_url');
    expect(invalidAnnouncement({ ...ok, sourceUrl: 'moe.gov.my' }, '2026-12-13')).toBe('source_url');
  });
  it('rejects an exam year far from now and a release before the exam year', () => {
    expect(invalidAnnouncement({ ...ok, examYear: 2020 }, '2026-12-13')).toBe('exam_year');
    expect(invalidAnnouncement({ ...ok, releaseDate: '2025-12-01' }, '2026-12-13')).toBe('release_date');
  });
});
