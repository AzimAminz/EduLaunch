import { sql } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';

const { programs, requirementConditions, requirements, translations } = schema;

/** No wording in the other language yet: in the queue, or one the checks refused. An admin who chose the official text has decided. */
export const waits = (t: { status: string; decidedBy: string | null }) => t.status === 'missing' || t.status === 'pending' || (t.status === 'rejected' && t.decidedBy === null);

/** SQL condition on `program`: its name, careers, fees or note, or a sentence or heading of its current requirements, still waits (see `waits`). */
export const programmeWaits = () => sql`exists (
  select 1 from ${translations} t
  where (t.status in ('missing', 'pending') or (t.status = 'rejected' and t.decided_by is null))
    and (t.source_text in (${programs.name}, ${programs.fees}, ${programs.note}) or t.source_text = any(${programs.careers}) or exists (
      select 1 from ${requirementConditions} c join ${requirements} r on r.id = c.requirement_id
      where r.program_id = ${programs.id} and r.review_status <> 'archived' and t.source_text in (c.official_text, c.section)
    ))
)`;
