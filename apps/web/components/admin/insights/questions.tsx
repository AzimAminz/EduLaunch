import type { ReactNode } from 'react';
import { leader, shortest } from '@/lib/admin/insight-findings';
import { withFilters, type InsightFilters } from '@/lib/admin/insight-params';
import type { Insights } from '@/lib/admin/insights';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { Meter } from '../charts';
import { Card } from '../ui';
import { Butterfly, Donut, Legend, PairedBars, PartsRow, People, RankedBars } from './charts';
import { StateMap } from './state-map';

type T = Dictionary['admin']['insights'];
export interface QuestionProps {
  data: Insights;
  locale: Locale;
  dict: Dictionary;
}

export const fieldNames = (data: Insights, locale: Locale) => {
  const names = new Map(data.fields.map((f) => [f.id, (locale === 'en' && f.nameEn) || f.name]));
  return (id: string) => names.get(id) ?? '';
};
export const blockerName = (b: NonNullable<Insights['blockers']['data']>[number], t: T, locale: Locale) =>
  b.subject ? (locale === 'en' && b.subject.nameEn) || b.subject.name : ((t.blockers.types as Record<string, string>)[b.key] ?? t.blockers.types.other);

/** The answers in one sentence each; null while there is not enough data. */
export function answers({ data, locale, dict }: QuestionProps) {
  const t = dict.admin.insights;
  const field = fieldNames(data, locale);
  const { interest, match, blockers } = data;
  const liked = interest.data && leader(interest.data, (f) => f.percent);
  const gap = match.data && leader(match.data, (f) => f.notYet);
  const people = gap ? Math.round(gap.notYet! / 10) : 0;
  const block = blockers.data && leader(blockers.data, (b) => b.percent);
  return {
    interest: interest.data && (liked ? format(t.interest.top, { field: field(liked.id), percent: liked.percent! }) : t.interest.tie),
    match: match.data && (gap && people ? format(t.match.gap, { n: people, field: field(gap.id) }) : match.data.some((f) => (f.notYet ?? 0) >= 5) ? t.match.even : t.match.none),
    blockers:
      blockers.data &&
      (!block ? (blockers.data.length ? t.blockers.tie : t.blockers.none) : block.subject ? format(t.blockers.grade, { subject: blockerName(block, t, locale) }) : format(t.blockers.other, { name: blockerName(block, t, locale) })),
    /** What the charts point at. */
    marks: { liked: liked?.id, gap: people ? gap!.id : undefined, people, block: block?.key },
  };
}

/** One question: its answer in a sentence, the chart, and how many students stand behind it. */
function Question({ title, answer, base, note, t, children, className }: { title: string; answer?: string | null; base: number | null; note?: string; t: T; children: ReactNode; className?: string }) {
  return (
    <Card title={title} className={className}>
      {answer && <p className="text-[19px] font-bold leading-snug">{answer}</p>}
      {children}
      <p className="mt-auto border-t border-line pt-3 text-[13px] text-muted">
        {base !== null && <span className="font-semibold text-navy">{format(t.base, { n: base })}. </span>}
        {note}
      </p>
    </Card>
  );
}

function NotEnough({ title, section, need, min, t, className }: { title: string; section: { base: number | null }; need: string; min: number; t: T; className?: string }) {
  const count = section.base === null ? format(t.notEnough.few, { min }) : format(t.notEnough.count, { n: section.base, min });
  return (
    <Card title={title} className={className}>
      <div className="flex flex-col gap-2 rounded-[12px] bg-bg p-4">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="font-semibold">{t.notEnough.title}</span>
          <span className="tabular-nums text-muted">{count}</span>
        </p>
        <Meter value={section.base ?? 0} max={min} label={count} />
        <p className="text-[13px] text-muted">{need}</p>
      </div>
    </Card>
  );
}

const ELIGIBLE = 'bg-info text-white';
const VERIFY = 'bg-warn text-navy';
const NOT_YET = 'bg-[#cfdcf7] text-navy';
const UNKNOWN = 'bg-idle-soft text-navy';

export function Questions({ data, locale, dict, filters, path }: QuestionProps & { filters: InsightFilters; path: string }) {
  const t = dict.admin.insights;
  const field = fieldNames(data, locale);
  const say = answers({ data, locale, dict });
  const min = data.minBase;
  const { interest, match, blockers, excellent, pathways, supply, states } = data;
  const chosen = excellent.data && leader(excellent.data.fields, (f) => f.excellent);
  const isSchool = !!filters.kumpulan && ['f1', 'f2', 'f3', 'f45'].includes(filters.kumpulan);

  const widest = pathways.data?.toSorted((a, b) => b.base - a.base)[0];
  const open = widest?.levels.toSorted((a, b) => b.eligible - a.eligible)[0];
  const hasInterest = !!interest.data;
  const short = hasInterest ? shortest(supply.fields) : null;
  const most = leader(supply.fields, (f) => f.programmes);
  const supplied = supply.fields.toSorted((a, b) => (b.interested ?? 0) - (a.interested ?? 0) || b.programmes - a.programmes);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {interest.data ? (
        <Question title={t.interest.title} answer={say.interest} base={interest.base} note={t.interest.note} t={t}>
          <RankedBars label={t.interest.title} few={t.few} topKey={say.marks.liked} bars={interest.data.map((f) => ({ key: f.id, label: field(f.id), value: f.percent }))} />
        </Question>
      ) : (
        <NotEnough title={t.interest.title} section={interest} need={t.notEnough.interest} min={min} t={t} />
      )}

      {match.data ? (
        <Question title={t.match.title} answer={say.match} base={match.base} note={t.match.note} t={t}>
          {say.marks.gap && <People n={say.marks.people} label={format(t.match.people, { n: say.marks.people })} />}
          <ul className="flex flex-col gap-2.5">
            {match.data.slice(0, 5).map((f) => (
              <PartsRow
                key={f.id}
                label={field(f.id)}
                strong={f.id === say.marks.gap}
                parts={[
                  { key: 'eligible', label: t.match.eligible, value: f.eligible, look: ELIGIBLE },
                  { key: 'verify', label: t.match.verify, value: f.verify, look: VERIFY },
                  { key: 'notYet', label: t.match.notYet, value: f.notYet, look: NOT_YET },
                  { key: 'unknown', label: t.match.unknown, value: f.unknown, look: UNKNOWN },
                ]}
              />
            ))}
          </ul>
          <Legend
            items={[
              { label: t.match.eligible, look: ELIGIBLE },
              { label: t.match.verify, look: VERIFY },
              { label: t.match.notYet, look: NOT_YET },
              ...(match.data.some((f) => f.unknown !== 0) ? [{ label: t.match.unknown, look: UNKNOWN }] : []),
            ]}
          />
        </Question>
      ) : (
        <NotEnough title={t.match.title} section={match} need={t.notEnough.match} min={min} t={t} />
      )}

      {blockers.data ? (
        <Question title={t.blockers.title} answer={say.blockers} base={blockers.base} note={t.blockers.note} t={t}>
          <RankedBars label={t.blockers.title} few={t.few} topKey={say.marks.block} bars={blockers.data.map((b) => ({ key: b.key, label: b.subject ? format(t.blockers.gradeOf, { subject: blockerName(b, t, locale) }) : blockerName(b, t, locale), value: b.percent }))} />
        </Question>
      ) : (
        <NotEnough title={t.blockers.title} section={blockers} need={t.notEnough.blockers} min={min} t={t} />
      )}

      {excellent.data ? (
        <Question
          title={t.excellent.title}
          answer={chosen ? format(t.excellent.top, { field: field(chosen.id), percent: chosen.excellent! }) : t.excellent.tie}
          base={excellent.base}
          note={t.excellent.note}
          t={t}
        >
          <Legend items={[{ label: t.excellent.excellent, look: 'bg-info-ink' }, { label: t.excellent.others, look: 'bg-[#8fb0f0]' }]} />
          <PairedBars
            first={t.excellent.excellent}
            second={t.excellent.others}
            few={t.few}
            rows={excellent.data.fields.filter((f) => f.excellent !== 0 || f.others !== 0).slice(0, 6).map((f) => ({ key: f.id, label: field(f.id), first: f.excellent, second: f.others }))}
          />
          {excellent.data.programmes.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <h3 className="text-[13px] font-medium text-muted">{t.excellent.programmes}</h3>
              <ol className="flex flex-col gap-1.5 text-sm">
                {excellent.data.programmes.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0">
                      {p.name}
                      {p.institution && <span className="text-muted"> · {p.institution}</span>}
                    </span>
                    <span className="font-semibold tabular-nums">{p.percent}%</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Question>
      ) : (
        <NotEnough title={t.excellent.title} section={excellent} need={(excellent.base ?? 0) >= min ? t.notEnough.excellentFew : t.notEnough.excellent} min={min} t={t} />
      )}

      {!isSchool &&
        (pathways.data && widest && open ? (
          <Question
            className="lg:col-span-2"
            title={t.pathways.title}
            answer={open.eligible >= open.verify ? format(t.pathways.top, { percent: open.eligible, group: t.groups[widest.group as keyof T['groups']], level: dict.levels[open.level] }) : format(t.pathways.verify, { group: t.groups[widest.group as keyof T['groups']] })}
            base={pathways.base}
            note={t.pathways.note}
            t={t}
          >
            <div className="flex flex-wrap gap-x-10 gap-y-5">
              {pathways.data.map((g) => (
                <section key={g.group} className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold">
                    {t.groups[g.group as keyof T['groups']]} <span className="font-normal text-muted">· {format(t.base, { n: g.base }).toLowerCase()}</span>
                  </h3>
                  <ul className="flex flex-wrap gap-x-5 gap-y-4">
                    {g.levels
                      .toSorted((a, b) => b.eligible - a.eligible)
                      .map((l) => {
                        const verify = l.verify ? format(t.pathways.plusVerify, { percent: l.verify }) : null;
                        const value = `${l.eligible}%`;
                        return (
                          <li key={l.level} className="flex w-[92px] sm:w-[124px] flex-col items-center gap-1.5 text-center">
                            <Donut value={l.eligible} second={l.verify} label={[`${dict.levels[l.level]}: ${value} ${t.pathways.eligible}`, verify].filter(Boolean).join(', ')}>
                              {value}
                            </Donut>
                            <span className="text-sm font-semibold leading-tight">{dict.levels[l.level]}</span>
                            {verify && <span className="text-[12px] leading-tight text-warn-ink">{verify}</span>}
                          </li>
                        );
                      })}
                  </ul>
                </section>
              ))}
            </div>
            <Legend items={[{ label: t.pathways.eligible, look: ELIGIBLE }, { label: t.pathways.verifyLabel, look: VERIFY }]} />
          </Question>
        ) : (
          <NotEnough className="lg:col-span-2" title={t.pathways.title} section={pathways} need={t.notEnough.pathways} min={min} t={t} />
        ))}

      <Question
        title={t.supply.title}
        answer={
          short
            ? format(t.supply.short, { percent: short.interested!, field: field(short.id), n: short.programmes, total: supply.programmes })
            : hasInterest
              ? t.supply.even
              : most && format(t.supply.programmesOnly, { field: field(most.id), n: most.programmes, total: supply.programmes })
        }
        base={hasInterest ? supply.base : null}
        note={hasInterest ? undefined : t.supply.waiting}
        t={t}
      >
        <Butterfly left={hasInterest ? t.supply.interest : null} right={t.supply.programmes} few={t.few} topKey={short?.id} rows={supplied.map((f) => ({ key: f.id, label: field(f.id), left: f.interested, right: f.programmes }))} />
      </Question>

      {states.data?.length ? (
        <Card title={t.states.title}>
          <StateMap
            // A new view may have another most liked field.
            key={say.marks.liked}
            t={t.states}
            initial={say.marks.liked ?? data.fields[0]!.id}
            fields={data.fields.map((f) => ({ id: f.id, label: field(f.id) }))}
            states={states.data.map((s) => ({ state: s.state, fields: s.fields, href: withFilters(path, { ...filters, negeri: s.state as InsightFilters['negeri'] }) }))}
          />
          <p className="mt-auto border-t border-line pt-3 text-[13px] text-muted">
            <span className="font-semibold text-navy">{format(t.base, { n: states.base! })}. </span>
            {t.states.note}
          </p>
        </Card>
      ) : (
        <NotEnough title={t.states.title} section={states} need={t.notEnough.states} min={min} t={t} />
      )}
    </div>
  );
}
