import { MalaysianStates, StudentGroups } from '@edulaunch/contracts';
import { z } from 'zod';

/** The statistics' filters, kept in the address so a view can be linked to. */
export const Ranges = ['30', '90', 'tahun'] as const;
/** Groups a view can be about; students without a level have nothing to show. */
export const ShownGroups = StudentGroups.filter((g) => g !== 'none');

const Keys = { kumpulan: z.enum(ShownGroups), negeri: z.enum(MalaysianStates), julat: z.enum(Ranges) } as const;
export type InsightFilters = { [K in keyof typeof Keys]?: z.infer<(typeof Keys)[K]> };
export type RawParams = Record<string, string | string[] | undefined>;

/** Unknown values are left out. */
export function readFilters(raw: RawParams): InsightFilters {
  const out: Record<string, string> = {};
  for (const [key, schema] of Object.entries(Keys)) {
    const parsed = schema.safeParse([raw[key]].flat()[0]);
    if (parsed.success) out[key] = parsed.data;
  }
  return out;
}

const DAY = 86_400_000;
const localDay = (at: number) => new Date(at + 8 * 3_600_000).toISOString().slice(0, 10);
/** The first day of a range, on Malaysian dates; "30 days" includes today. */
export const firstDay = (julat: InsightFilters['julat'], now: number) => (!julat ? undefined : julat === 'tahun' ? `${localDay(now).slice(0, 4)}-01-01` : localDay(now - (Number(julat) - 1) * DAY));

const search = (values: Record<string, string | undefined>) => {
  const qs = new URLSearchParams(Object.entries(values).filter((e): e is [string, string] => !!e[1])).toString();
  return qs ? `?${qs}` : '';
};
export const apiQuery = (f: InsightFilters, now: number) => search({ group: f.kumpulan, state: f.negeri, from: firstDay(f.julat, now) });
export const withFilters = (path: string, f: InsightFilters) => path + search(f);
