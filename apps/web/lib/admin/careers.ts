import type { CareerDraftsAnswer } from './api';

type Field = CareerDraftsAnswer['fields'][number];

/** A field with proposals no admin has looked at yet: what the home page counts. Once decided it never comes back. */
export const awaitsChoice = (f: Pick<Field, 'isGap' | 'drafts'>) => f.isGap && f.drafts.length > 0 && f.drafts.every((d) => d.status === 'pending');
