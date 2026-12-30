import { campusState, tidyCampus } from '@/lib/admin/campuses';

/** A long list of campuses, closed until asked for and grouped by state, so a student finds the ones near home. */
export function CampusList({ campuses, summary }: { campuses: readonly string[]; summary: string }) {
  const byState = new Map<string, string[]>();
  for (const campus of campuses.map(tidyCampus)) {
    const state = campusState(campus);
    // The state is the heading, so it is not repeated after each name.
    const name = state ? campus.slice(0, campus.lastIndexOf(',')).trim() : campus;
    byState.set(state ?? '', [...(byState.get(state ?? '') ?? []), name]);
  }
  const states = [...byState].sort(([a], [b]) => a.localeCompare(b, 'ms'));
  return (
    <details className="rounded-[14px] bg-bg px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">{summary}</summary>
      <dl className="mt-3 grid max-h-[260px] gap-x-4 gap-y-3 overflow-y-auto sm:grid-cols-2" data-lenis-prevent>
        {states.map(([state, names]) => (
          <div key={state}>
            {state && <dt className="text-[12px] font-semibold text-muted">{state}</dt>}
            {names.map((n) => (
              <dd key={n}>{n}</dd>
            ))}
          </div>
        ))}
      </dl>
    </details>
  );
}
