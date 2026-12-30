import 'server-only';
import { StudentGroups, StudyLevel } from '@edulaunch/contracts';
import { z } from 'zod';
import { callService } from './service';

/** The statistics as the recommendation service works them out: whole percents, null where fewer than five students stand behind one. */
const n = z.number();
const Share = n.nullable();
/** `data` is null until enough students stand behind the answer. */
const section = <T extends z.ZodType>(data: T) => z.object({ base: Share, data: data.nullable() });
const Named = z.object({ id: z.string(), name: z.string(), nameEn: z.string().nullable() });

const Insights = z.object({
  students: Share,
  minBase: n,
  fields: z.array(Named),
  interest: section(z.array(z.object({ id: z.string(), percent: Share }))),
  match: section(z.array(z.object({ id: z.string(), eligible: Share, verify: Share, notYet: Share, unknown: Share }))),
  blockers: section(z.array(z.object({ key: z.string(), percent: n, subject: Named.omit({ id: true }).nullable() }))),
  excellent: section(
    z.object({
      fields: z.array(z.object({ id: z.string(), excellent: Share, others: Share })),
      programmes: z.array(z.object({ id: z.string(), percent: n, name: z.string(), institution: z.string().nullable() })),
    }),
  ),
  pathways: section(z.array(z.object({ group: z.enum(StudentGroups), base: n, levels: z.array(z.object({ level: StudyLevel, eligible: n, verify: n })) }))),
  supply: z.object({ base: Share, programmes: n, fields: z.array(z.object({ id: z.string(), programmes: n, interested: Share })) }),
  states: section(z.array(z.object({ state: z.string(), base: n, fields: z.array(z.object({ id: z.string(), percent: Share })) }))),
  due: n,
  refreshing: z.object({ done: n, total: n, failed: n }).nullable(),
});
export type Insights = z.infer<typeof Insights>;

/** `query` comes from `apiQuery`. */
export const getInsights = (token: string, query: string) => callService('recommendation', token, `/insights${query}`, Insights);
export const refreshInsights = (token: string) => callService('recommendation', token, '/insights/refresh', z.object({ total: n }), { method: 'POST' });
