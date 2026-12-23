import { sql } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';

const { programs, requirementConditions, requirements, translations } = schema;

/** No wording in the other language yet: in the queue, or one the checks refused. An admin who chose the official text has decided. */
export const waits = (t: { status: string; decidedBy: string | null }) => t.status === 'missing' || t.status === 'pending' || (t.status === 'rejected' && t.decidedBy === null);

/**
 * SQL condition on `program`: its name, careers, fees or note, or a sentence or heading of its current requirements, still waits (see `waits`).
 * It starts from the few waiting texts and finds their programmes, rather than searching every requirement of every
 * programme for every text (which took seconds).
 */
export const programmeWaits = () => {
  const waiting = sql`select t.source_text from ${translations} t where t.status in ('missing', 'pending') or (t.status = 'rejected' and t.decided_by is null)`;
  return sql`(exists (
    select 1 from (${waiting}) w where w.source_text in (${programs.name}, ${programs.fees}, ${programs.note}) or w.source_text = any(${programs.careers})
  ) or ${programs.id} in (
    select r.program_id from ${requirements} r
    join ${requirementConditions} c on c.requirement_id = r.id
    join (${waiting}) w on w.source_text in (c.official_text, c.section)
    where r.review_status <> 'archived'
  ))`;
};
