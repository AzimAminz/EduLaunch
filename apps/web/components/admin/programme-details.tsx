import type { ReactNode } from 'react';
import type { PendingDetails } from '@/lib/admin/api';
import { changedFields } from '@/lib/admin/programme-workflow';
import { averageGroup } from '@/lib/merit/compare';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon, type AdminIconName } from './icons';
import { Card, Chip } from './ui';

/** Names for the IDs and codes a programme stores, so the page shows words. */
export interface DetailNames {
  institutions: ReadonlyMap<string, string>;
  fields: ReadonlyMap<string, string>;
  nec: ReadonlyMap<string, string>;
}

type Show = Partial<Record<keyof PendingDetails, (value: PendingDetails[keyof PendingDetails]) => string>>;

/** Turns each stored value into the words an admin reads, shared by the details view and the change table. */
function shows(dict: Dictionary, names: DetailNames): Show {
  const v = dict.admin.programme.values;
  const text = (x: unknown) => (x === null || x === undefined || x === '' ? v.none : String(x));
  const yesNo = (x: unknown) => (x ? v.yes : v.no);
  return {
    institutionId: (x) => (x ? (names.institutions.get(String(x)) ?? v.none) : v.none),
    studyLevel: (x) => dict.levels[x as keyof Dictionary['levels']] ?? text(x),
    name: text,
    programCode: text,
    internalCode: text,
    faculty: text,
    necCode: (x) => (x ? `${x} · ${names.nec.get(String(x)) ?? ''}` : v.none),
    durationSemesters: (x) => (typeof x === 'number' ? format(v.duration, { n: x, years: x / 2 }) : v.none),
    studyMode: (x) => (x ? dict.admin.programmeForm.studyModes[x as keyof Dictionary['admin']['programmeForm']['studyModes']] : v.none),
    campuses: (x) => ((x as string[] | undefined)?.length ? (x as string[]).join('; ') : v.none),
    fieldIds: (x) => ((x as string[]).length ? (x as string[]).map((id) => names.fields.get(id) ?? id).join(', ') : v.none),
    hasInterview: yesNo,
    bumiputeraOnly: yesNo,
    isStem: yesNo,
    isTvet: yesNo,
    jointDegree: yesNo,
    feeder: yesNo,
    careers: (x) => ((x as string[] | undefined)?.length ? (x as string[]).join(', ') : v.none),
    fees: text,
    note: text,
    sourceUrl: text,
  };
}

/** The label of each field, as on the form. */
function labels(dict: Dictionary): Record<keyof PendingDetails, string> {
  const f = dict.admin.programmeForm;
  return {
    institutionId: f.institution,
    studyLevel: f.level,
    name: f.name,
    programCode: f.programCode,
    internalCode: f.internalCode,
    faculty: f.faculty,
    necCode: f.nec,
    durationSemesters: f.duration,
    studyMode: f.studyMode,
    campuses: f.campuses,
    fieldIds: f.fields,
    hasInterview: f.interview,
    bumiputeraOnly: f.bumiputera,
    isStem: f.stem,
    isTvet: f.tvet,
    jointDegree: f.jointDegree,
    feeder: f.feeder,
    careers: f.careers,
    fees: f.fees,
    note: f.note,
    sourceUrl: f.sourceUrl,
  };
}

/** The programme's admission facts from ePanduan: its entry routes and its newest average merit. */
export interface AdmissionFacts {
  entryRoutes: string[];
  averageMerit: { intakeYear: number; value: number } | null;
}

const CAREERS_SHOWN = 8;

/**
 * The programme's details, read only: the figures an admin checks first as tiles, its features as chips, then the
 * rest as a short list. What is not filled in is named once at the end instead of filling the page with dashes.
 */
export function ProgrammeDetails({ details, dict, names, admission, word = (text) => text }: {
  details: PendingDetails;
  dict: Dictionary;
  names: DetailNames;
  admission?: AdmissionFacts;
  /** Shows an official text (name, career, fees, note) in the language being read. */
  word?: (text: string, chip?: boolean) => ReactNode;
}) {
  const p = dict.admin.programme;
  const m = p.merit;
  const show = shows(dict, names);
  const label = labels(dict);
  const stream = details.studyLevel === 'form4_stream';
  const flags = (['hasInterview', 'bumiputeraOnly', 'isStem', 'isTvet', 'jointDegree', 'feeder'] as const).filter((k) => details[k]);
  const routes: Record<string, string> = dict.requirements.routes;
  const group = averageGroup(admission?.entryRoutes ?? []);
  const years = details.durationSemesters ? details.durationSemesters / 2 : null;
  const tiles: Array<{ icon: AdminIconName; label: string; value: string | null; note?: string }> = stream
    ? [{ icon: 'calendar', label: label.durationSemesters, value: details.durationSemesters ? String(details.durationSemesters) : null }]
    : [
        { icon: 'calendar', label: label.durationSemesters, value: details.durationSemesters ? String(details.durationSemesters) : null, note: years ? format(dict.admin.programmeForm.yearsHint, { years }) : undefined },
        { icon: 'briefcase', label: label.studyMode, value: details.studyMode ? show.studyMode!(details.studyMode) : null },
        {
          icon: 'gauge',
          label: m.label,
          value: admission?.averageMerit ? `${admission.averageMerit.value.toFixed(2)}%` : null,
          note: admission?.averageMerit
            ? format(m.detail, { year: admission.averageMerit.intakeYear, group: group === 'preu' ? m.groupPreu : group === 'spm' ? m.groupSpm : m.groupUnknown })
            : group
              ? m.none
              : m.noneForRoutes,
        },
        { icon: 'mapPin', label: label.campuses, value: details.campuses?.length ? String(details.campuses.length) : null },
      ];
  const rows = (stream ? (['name', 'fieldIds'] as const) : (['name', 'necCode', 'fieldIds', 'faculty', 'campuses', 'programCode', 'internalCode', 'fees', 'note'] as const)).map((key) => ({ key, text: show[key]!(details[key]) }));
  const empty = p.values.none;
  const missing = [...rows.filter((r) => r.text === empty).map((r) => label[r.key]), ...(stream || details.careers?.length ? [] : [label.careers]), ...(stream || details.sourceUrl ? [] : [label.sourceUrl])];
  const careers = details.careers ?? [];
  const chip = (text: string) => <li key={text}>{word(text, true)}</li>;

  return (
    <div className="flex flex-col gap-5">
      <dl className={`grid grid-cols-2 gap-2 ${stream ? '' : 'lg:grid-cols-4'}`}>
        {tiles.map((x) => (
          <div key={x.label} className="flex min-w-0 flex-col gap-1 rounded-[12px] bg-bg px-3.5 py-3">
            <dt className="flex items-center gap-1.5 text-[12px] font-medium text-muted">
              <AdminIcon name={x.icon} size={14} />
              <span className="truncate">{x.label}</span>
            </dt>
            <dd className={`text-[17px] font-bold leading-tight tabular-nums ${x.value ? '' : 'text-muted'}`}>{x.value ?? empty}</dd>
            {x.note && <dd className="text-[12px] leading-snug text-muted">{x.note}</dd>}
          </div>
        ))}
      </dl>

      {(flags.length > 0 || !!admission?.entryRoutes.length) && (
        <ul className="flex flex-wrap gap-1.5">
          {admission?.entryRoutes.map((r) => (
            <li key={r}>
              <Chip tone="info" icon="route">
                {routes[r] ?? r}
              </Chip>
            </li>
          ))}
          {flags.map((k) => (
            <li key={k}>
              <Chip tone="warn" icon="tag">
                {label[k]}
              </Chip>
            </li>
          ))}
        </ul>
      )}

      <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        {rows
          .filter((r) => r.text !== empty)
          .map((r) => (
            <div key={r.key} className={`flex min-w-0 flex-col gap-0.5 ${r.text.length > 120 ? 'md:col-span-2' : ''}`}>
              <dt className="text-[12px] font-medium text-muted">{label[r.key]}</dt>
              <dd className="break-words text-sm font-medium leading-relaxed">{r.key === 'name' || r.key === 'fees' || r.key === 'note' ? word(r.text) : r.text}</dd>
            </div>
          ))}
        {!stream && careers.length > 0 && (
          <div className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
            <dt className="text-[12px] font-medium text-muted">{label.careers}</dt>
            <dd>
              <ul className="flex flex-wrap gap-1.5">{careers.slice(0, CAREERS_SHOWN).map(chip)}</ul>
              {careers.length > CAREERS_SHOWN && (
                <details className="mt-1.5 text-[13px]">
                  <summary className="inline-block min-h-8 cursor-pointer list-none py-1 font-semibold text-info hover:underline [&::-webkit-details-marker]:hidden">{format(p.moreItems, { n: careers.length - CAREERS_SHOWN })}</summary>
                  <ul className="mt-1 flex flex-wrap gap-1.5">{careers.slice(CAREERS_SHOWN).map(chip)}</ul>
                </details>
              )}
            </dd>
          </div>
        )}
        {!stream && details.sourceUrl && (
          <div className="flex min-w-0 flex-col gap-0.5 md:col-span-2">
            <dt className="text-[12px] font-medium text-muted">{label.sourceUrl}</dt>
            <dd className="min-w-0 text-sm">
              <a href={details.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium text-info hover:underline">
                <AdminIcon name="external" size={14} className="shrink-0" />
                <span className="truncate">{details.sourceUrl.replace(/^https?:\/\//, '')}</span>
              </a>
            </dd>
          </div>
        )}
      </dl>
      {missing.length > 0 && (
        <p className="text-[13px] text-muted">
          {p.notFilled} <span className="font-medium text-navy">{missing.join(', ')}</span>
        </p>
      )}
    </div>
  );
}

/** A pending change: each changed field, now and proposed, side by side (stacked on a phone). */
export function ProgrammeChanges({ live, proposed, dict, names, by }: { live: PendingDetails; proposed: PendingDetails; dict: Dictionary; names: DetailNames; by: string }) {
  const c = dict.admin.programme.changes;
  const label = labels(dict);
  const rows = changedFields(live, proposed, shows(dict, names));
  return (
    <Card title={c.title} icon="pencil" action={<span className="text-[13px] text-muted">{format(c.by, { who: by })}</span>}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{c.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.field} className="flex flex-col gap-1.5">
              <p className="text-[13px] font-semibold">{label[r.field as keyof PendingDetails]}</p>
              <div className="grid gap-1.5 text-sm md:grid-cols-2">
                <p className="break-words rounded-[10px] bg-bad-soft px-3 py-2 text-bad-ink">
                  <span className="block text-[12px] font-medium opacity-80">{c.now}</span>
                  {r.before}
                </p>
                <p className="break-words rounded-[10px] bg-ok-soft px-3 py-2 font-medium text-ok-ink">
                  <span className="block text-[12px] font-medium opacity-80">{c.proposed}</span>
                  {r.after}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
