import { z } from 'zod';
import type { Database } from '@edulaunch/nest-kit';
import * as schema from '../infrastructure/db/schema.js';

/** The snapshot the content service writes from eMASCO (content_service.tools.masco_snapshot). */
export const MascoSnapshot = z.object({
  edition: z.string(),
  source: z.string(),
  url: z.url(),
  retrievedAt: z.iso.date(),
  unitGroups: z.array(
    z.object({
      code: z.string().regex(/^\d{4}$/),
      title: z.string().min(1),
      titleEn: z.string().nullable(),
      critical: z.boolean(),
      salaries: z.array(z.object({ qualification: z.string(), amount: z.number().int().positive() })),
    }),
  ),
  occupations: z.array(
    z.object({
      code: z.string().regex(/^\d{4}-\d{2}$/),
      title: z.string().min(1),
      titleEn: z.string().nullable(),
      tvet: z.boolean(),
      nec: z.array(z.string().regex(/^\d{4}$/)),
    }),
  ),
});
export type MascoSnapshot = z.infer<typeof MascoSnapshot>;

const BATCH = 500;
const chunks = <T>(rows: T[]) => Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) => rows.slice(i * BATCH, (i + 1) * BATCH));

/** Replaces the MASCO reference tables with one snapshot, in one transaction (all or nothing). */
export class MascoLoader {
  constructor(private readonly db: Database<typeof schema>) {}

  async run(input: unknown): Promise<{ unitGroups: number; occupations: number; necLinks: number }> {
    const data = MascoSnapshot.parse(input);
    const units = new Set(data.unitGroups.map((u) => u.code));
    // An occupation always sits under a unit group read in the same run.
    const occupations = data.occupations.filter((o) => units.has(o.code.slice(0, 4)));
    const links = occupations.flatMap((o) => [...new Set(o.nec)].map((necCode) => ({ occupationCode: o.code, necCode })));
    await this.db.transaction(async (tx) => {
      await tx.delete(schema.mascoUnitGroups); // cascades to occupations and their NEC links
      await tx.delete(schema.mascoReleases);
      await tx.insert(schema.mascoReleases).values({ edition: data.edition, source: data.source, url: data.url, retrievedAt: data.retrievedAt });
      for (const rows of chunks(data.unitGroups)) await tx.insert(schema.mascoUnitGroups).values(rows);
      for (const rows of chunks(occupations)) await tx.insert(schema.mascoOccupations).values(rows.map((o) => ({ code: o.code, unitCode: o.code.slice(0, 4), title: o.title, titleEn: o.titleEn, tvet: o.tvet })));
      for (const rows of chunks(links)) await tx.insert(schema.mascoOccupationNecs).values(rows);
    });
    return { unitGroups: data.unitGroups.length, occupations: occupations.length, necLinks: links.length };
  }
}
