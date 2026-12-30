'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { SkillsAnswer } from '@/lib/admin/api';
import { pageOf } from '@/lib/admin/list-params';
import { placeSkillsCourse, readSkillsList } from '@/lib/admin/skills-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { Chip, EmptyState, IconText, Pagination, buttonClass, focusRing } from './ui';

type T = Dictionary['admin']['skills'];
type Course = SkillsAnswer['courses'][number];
interface FieldGroup {
  name: string;
  fields: Array<{ key: string; name: string }>;
}

const PAGE = 15;
const REFRESH_MS = 5000;
const FILTERS = ['all', 'none', 'admin'] as const;
type Filter = (typeof FILTERS)[number];
const matches: Record<Filter, (c: Course) => boolean> = { all: () => true, none: (c) => c.field === null, admin: (c) => c.method === 'admin' };

/** Reads JPK's list now instead of waiting for the weekly reading, and says how far it is. */
export function ReadSkillsList({ locale, t, run }: { locale: string; t: T; run: { pages: number; pagesRead: number } | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const running = run !== null;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [running, router]);
  return (
    <>
      {run && <span role="status" className="text-[13px] tabular-nums text-muted">{run.pages ? format(t.progress, { read: run.pagesRead, pages: run.pages }) : t.starting}</span>}
      <button
        type="button"
        disabled={pending || running}
        onClick={() =>
          start(async () => {
            if (!(await readSkillsList(locale)).ok) toast(t.startError, 'bad');
          })
        }
        className={buttonClass('secondary', 'sm')}
      >
        <IconText icon="rotate" busy={pending || running}>
          {running ? t.reading : t.readNow}
        </IconText>
      </button>
    </>
  );
}

/** Every course with its field in a select: a change is saved at once, and the AI leaves it alone from then on. */
export function SkillsCourses({ locale, courses, groups, t, paging }: { locale: string; courses: Course[]; groups: FieldGroup[]; t: T; paging: Dictionary['admin']['pagination'] }) {
  const top = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const names = new Map(groups.flatMap((g) => g.fields.map((f) => [f.key, f.name] as const)));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = courses.filter(matches[filter]).filter((c) => {
    const text = `${c.name} ${c.field ? (names.get(c.field) ?? '') : ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const shown = pageOf(found, page, PAGE);
  return (
    <div ref={top} className="flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label={t.search}
          placeholder={t.search}
          className={`h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-sm sm:max-w-[360px] lg:h-10 ${focusRing}`}
        />
        <div role="group" aria-label={t.filter} className="flex flex-wrap gap-1.5">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors ${focusRing} ${filter === key ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-navy/30'}`}
            >
              {t.filters[key]}
              <span className={`tabular-nums ${filter === key ? 'text-white/70' : 'text-muted'}`}>{courses.filter(matches[key]).length}</span>
            </button>
          ))}
        </div>
      </div>
      {found.length === 0 ? (
        <EmptyState icon="search" text={t.noMatch} />
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line rounded-[14px] border border-line bg-white">
            {shown.items.map((c) => (
              <CourseRow key={c.name} locale={locale} course={c} groups={groups} t={t} />
            ))}
          </ul>
          <Pagination
            page={shown.page}
            pageSize={PAGE}
            total={found.length}
            unit={t.unit}
            compact
            href={(p) => () => {
              setPage(p);
              top.current?.scrollIntoView({ block: 'start' });
            }}
            t={paging}
          />
        </>
      )}
    </div>
  );
}

function CourseRow({ locale, course: c, groups, t }: { locale: string; course: Course; groups: FieldGroup[]; t: T }) {
  const [pending, start] = useTransition();
  const save = (field: string) =>
    start(async () => {
      const r = await placeSkillsCourse(locale, { name: c.name, field: field || null });
      toast(r.ok ? format(t.saved, { name: c.name }) : t.saveError, r.ok ? 'ok' : 'bad');
    });
  // Not in JPK's list: a Kolej Vokasional course, or one no centre teaches any more.
  const facts = c.levels.length ? format(t.facts, { levels: c.levels.join(', '), n: c.centres }) : t.notListed;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-snug">{c.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          {facts}
          {c.method === 'admin' && <Chip tone="ok">{t.byAdmin}</Chip>}
          {c.method === null && <Chip tone="warn">{t.waiting}</Chip>}
        </p>
      </div>
      <label className="relative flex w-full shrink-0 items-center sm:w-[280px]">
        <span className="sr-only">{format(t.fieldOf, { name: c.name })}</span>
        <select
          value={c.field ?? ''}
          disabled={pending}
          onChange={(e) => save(e.target.value)}
          className={`h-11 w-full appearance-none truncate rounded-[10px] border border-line bg-white pl-3.5 pr-9 text-[13px] text-navy hover:border-navy/30 lg:h-9 ${focusRing}`}
        >
          <option value="">{t.noField}</option>
          {groups.map((g) => (
            <optgroup key={g.name} label={g.name}>
              {g.fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <AdminIcon name={pending ? 'spinner' : 'chevronDown'} size={14} className="pointer-events-none absolute right-3 text-muted" />
      </label>
    </li>
  );
}
