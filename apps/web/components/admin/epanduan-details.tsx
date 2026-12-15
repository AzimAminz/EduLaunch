import type { FoundProgramme, SpecialRequirement } from '@/lib/admin/api';
import { careerList } from '@/lib/admin/epanduan-import';
import { groupCategories } from '@/lib/admin/epanduan-text';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { CategoryTabs } from './category-tabs';
import { AdminIcon } from './icons';

type ImportDict = Dictionary['admin']['institutions']['import'];

/** "SPM tahun semasa", "Diploma UA"… for an ePanduan candidate category. */
export function categoryLabel(jenprog: string, category: string, m: ImportDict): string {
  const labels: Record<string, string> = m.categories;
  return labels[`${jenprog}:${category}`] ?? `${jenprog.toUpperCase()} ${category}`;
}

/** Everything ePanduan shows for one programme, read at a glance: details, requirements by category, fees, careers. */
export function FoundDetailsBody({ programme, special, m }: {
  programme: FoundProgramme;
  special: SpecialRequirement[];
  m: ImportDict;
}) {
  const info: Array<[string, string | null]> = [
    [m.info.level, programme.levelText],
    [m.info.duration, programme.durationSemesters ? format(m.semesters, { n: programme.durationSemesters }) : null],
    [m.info.mode, programme.studyMode ? m.info.modes[programme.studyMode] : null],
    [m.info.nec, programme.necCode ? `${programme.necCode} · ${programme.necName ?? ''}`.replace(/ · $/, '') : null],
    [m.info.interview, programme.hasInterview === null ? null : programme.hasInterview ? m.info.yes : m.info.no],
    [m.info.year, programme.year ? String(programme.year) : null],
  ];
  const careers = careerList(programme.careers);
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {info
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[12px] text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
      </dl>
      {programme.note && (
        <p className="rounded-[10px] bg-warn-soft px-3 py-2 text-warn-ink">
          <span className="font-semibold">{m.info.note}: </span>
          {programme.note}
        </p>
      )}
      <CategoryTabs groups={groupCategories(programme.categories, special)} m={m} />
      {(programme.fees || programme.careers) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {programme.careers && (
            <section className="flex flex-col gap-1.5 rounded-[12px] border border-line bg-white p-3">
              <h4 className="text-[13px] font-semibold">{m.careers}</h4>
              {careers ? (
                <ul className="flex flex-wrap gap-1">
                  {careers.map((c) => (
                    <li key={c} className="rounded-full bg-idle-soft px-2 py-0.5 text-[12px] text-idle-ink">
                      {c}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="leading-relaxed">{programme.careers}</p>
              )}
            </section>
          )}
          {programme.fees && (
            <section className="flex flex-col gap-1.5 rounded-[12px] border border-line bg-white p-3">
              <h4 className="text-[13px] font-semibold">{m.fees}</h4>
              <p className="leading-relaxed text-muted">{programme.fees}</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** The details behind a disclosure, so a long list stays short until a row is opened. */
export function FoundDetails({ programme, special, m, open = false }: { programme: FoundProgramme; special: SpecialRequirement[]; m: ImportDict; open?: boolean }) {
  return (
    <details open={open} className="group">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md text-[13px] font-semibold text-info hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 [&::-webkit-details-marker]:hidden">
        <AdminIcon name="chevronRight" size={13} className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
        {m.details}
      </summary>
      <div className="mt-1 rounded-[12px] bg-bg p-4">
        <FoundDetailsBody programme={programme} special={special} m={m} />
      </div>
    </details>
  );
}
