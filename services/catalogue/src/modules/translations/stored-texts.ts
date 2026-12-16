import { tidyCareer, tidyNote, tidyOfficialText } from '@edulaunch/contracts';
import type { Database } from '@edulaunch/nest-kit';
import { eq, isNotNull } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';

const { programs, requirementConditions, translations } = schema;

/**
 * Official texts stored before they were tidied on saving (or by an older version of the tidying), repaired once at
 * start-up. An admin's own translation of a text moves with it. Returns how many texts changed.
 */
export async function tidyStoredTexts(db: Database<typeof schema>): Promise<number> {
  return db.transaction(async (tx) => {
    const renamed = new Map<string, string>();
    const tidy = (text: string, by: (t: string) => string) => {
      const out = by(text);
      if (out !== text && out) renamed.set(text, out);
      return out;
    };
    const sentences = await tx.selectDistinct({ text: requirementConditions.officialText }).from(requirementConditions).where(isNotNull(requirementConditions.officialText));
    for (const { text } of sentences) {
      const out = tidy(text!, tidyOfficialText);
      if (out && out !== text) await tx.update(requirementConditions).set({ officialText: out }).where(eq(requirementConditions.officialText, text!));
    }

    type Details = { careers: string[]; fees: string | null; note: string | null };
    const details = <T extends Partial<Details>>(p: T): T => ({
      ...p,
      ...(p.careers && { careers: [...new Map(p.careers.map((c) => tidy(c, tidyCareer)).filter(Boolean).map((c) => [c.toLowerCase(), c])).values()] }),
      ...(p.fees && { fees: tidy(p.fees, tidyOfficialText) }),
      ...(p.note && { note: tidy(p.note, tidyNote) }),
    });
    for (const p of await tx.select({ id: programs.id, careers: programs.careers, fees: programs.fees, note: programs.note, pendingChanges: programs.pendingChanges }).from(programs)) {
      const { id, pendingChanges, ...live } = p;
      const next = { ...details(live), pendingChanges: pendingChanges && details(pendingChanges) };
      if (JSON.stringify(next) !== JSON.stringify({ ...live, pendingChanges })) await tx.update(programs).set(next).where(eq(programs.id, id));
    }

    const rows = await tx.select({ id: translations.id, source: translations.source, decidedBy: translations.decidedBy }).from(translations);
    const taken = new Set(rows.map((r) => r.source));
    for (const r of rows) {
      const to = r.decidedBy && renamed.get(r.source);
      if (!to || taken.has(to)) continue;
      taken.add(to);
      await tx.update(translations).set({ source: to }).where(eq(translations.id, r.id));
    }
    return renamed.size;
  });
}
