import { describe, expect, it } from 'vitest';
import { afterForm3Reminders } from './after-form3';
import type { AfterForm3Status } from './api';

const institutions = [
  { id: 'kv', type: 'vocational_college' },
  { id: 'kpm', type: 'secondary_school' },
  { id: 'um', type: 'public_university' },
];
const changes = { newColleges: [], goneColleges: [], newOffers: [], goneOffers: [], renamedCourses: [], changedDescriptions: [], conditionsChanged: false };
const status = (kv: Partial<AfterForm3Status['kv']>, due = false) => ({ kv: { due: false, last: null, changes: null, ...kv }, kpm: { due } }) as unknown as AfterForm3Status;
const last = (s: string) => ({ status: s }) as unknown as AfterForm3Status['kv']['last'];

describe('afterForm3Reminders', () => {
  it('says nothing while everything is up to date, or when the status could not be read', () => {
    expect(afterForm3Reminders(status({}), institutions)).toEqual([]);
    expect(afterForm3Reminders(null, institutions)).toEqual([]);
  });

  it('reminds of the portal and the circulars from July', () => {
    expect(afterForm3Reminders(status({ due: true }, true), institutions)).toEqual([
      { institutionId: 'kv', source: 'kv', kind: 'due' },
      { institutionId: 'kpm', source: 'kpm', kind: 'check' },
    ]);
    expect(afterForm3Reminders(status({ due: true, last: last('not_open') }), institutions)[0]!.kind).toBe('waiting');
    expect(afterForm3Reminders(status({ due: true, last: last('failed') }), institutions)[0]!.kind).toBe('failed');
  });

  it('asks for the drafts once a session was read, and skips an institution the catalogue does not have', () => {
    expect(afterForm3Reminders(status({ changes }), institutions)[0]!.kind).toBe('ready');
    expect(afterForm3Reminders(status({ changes }, true), [])).toEqual([]);
  });
});
