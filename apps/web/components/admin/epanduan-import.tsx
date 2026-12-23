'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EpanduanCategories } from '@edulaunch/contracts';
import { acceptFoundProgrammes, readSpecialFor, refreshEpanduanDrafts, startEpanduanImport, type AdminFormState } from '@/lib/admin/actions';
import type { ImportProgress, InstitutionProgramme, SpecialRequirement } from '@/lib/admin/api';
import { acceptable, type ImportRow, type ImportStatus } from '@/lib/admin/epanduan-import';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { Meter } from './charts';
import { FoundDetailsBody, categoryLabel } from './epanduan-details';
import { ImportSteps, type Step } from './import-steps';
import { Modal } from '@/components/ui/modal';
import { AdminIcon } from './icons';
import { Callout, Card, Chip, EmptyState, Explain, IconText, Pagination, RowLink, buttonClass, focusRing, listStyle, type Tone } from './ui';

export interface RunSummary {
  status: 'running' | 'done' | 'failed';
  pagesRead: number;
  /** The category being read ("stpm:S"), while running. */
  currentCategory: string | null;
  /** Its place among the categories read (1-based) and how many there are. */
  categoryIndex: number;
  categoryCount: number;
  found: number;
  error: string | null;
  /** "3 minutes ago", worked out on the server. */
  when: string;
}

interface Props {
  locale: Locale;
  institutionId: string;
  code: string;
  shared: boolean;
  run: RunSummary | null;
  rows: ImportRow[];
  /** Syarat Khas read so far for found programmes (only accepted ones are read). */
  special: SpecialRequirement[];
  missing: InstitutionProgramme[];
  counts: Record<ImportStatus | 'missing', number>;
  t: Dictionary['admin'];
  levels: Dictionary['levels'];
}

/** Only what needs the admin: programmes the same as in the catalogue are on the Programmes tab already. */
type Filter = 'new' | 'changed' | 'missing';
/** Programmes per page of the table. */
const PAGE = 20;
/** Programmes saved per request, so the admin sees progress and a cut connection loses little. */
const BATCH = 10;
/** Remembers, on this device, that the read was started here and its programmes should become drafts by themselves. */
const autoKey = (institutionId: string) => `edulaunch:epanduan-auto:${institutionId}`;
/** Institutions whose programmes are being saved now (the tab may be opened again meanwhile). */
const saving = new Set<string>();
const TONE: Record<ImportStatus, Tone> = { new: 'info', changed: 'warn', same: 'idle' };

/**
 * "Programmes from ePanduan" on an institution's profile: the admin starts a read, and what is found becomes drafts
 * by itself, requirements and translation included, to check and publish on the Programmes tab. Only a code shared by
 * many colleges needs the admin to pick; the list is also there to accept again by hand.
 */
export function EpanduanImport({ locale, institutionId, code, shared, run, rows, special, missing, counts, t, levels }: Props) {
  const m = t.institutions.import;
  const router = useRouter();
  const [startState, onStart, starting] = useFormAction<AdminFormState>(startEpanduanImport, {});
  const [acceptState, setAcceptState] = useState<AdminFormState>({});
  // Opens on what can be accepted, when that is of one kind.
  const firstFilter = (c: typeof counts): Filter => (c.new ? 'new' : c.changed ? 'changed' : c.missing ? 'missing' : 'new');
  const [filter, setFilter] = useState<Filter>(() => firstFilter(counts));
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const accepting = progress !== null;
  const accept = useCallback(
    async (codes: string[]) => {
      if (codes.length === 0 || saving.has(institutionId)) return;
      saving.add(institutionId);
      setAcceptState({});
      setProgress({ done: 0, total: codes.length });
      const imported: NonNullable<AdminFormState['imported']> = { created: 0, updated: 0, failed: 0, failures: [] };
      let error: AdminFormState['error'];
      try {
        await readSpecialFor(locale, institutionId, codes);
        for (let i = 0; i < codes.length && !error; i += BATCH) {
          const result = await acceptFoundProgrammes(locale, institutionId, codes.slice(i, i + BATCH));
          error = result.error;
          imported.created += result.imported?.created ?? 0;
          imported.updated += result.imported?.updated ?? 0;
          imported.failed += result.imported?.failed ?? 0;
          imported.failures!.push(...(result.imported?.failures ?? []));
          setProgress({ done: Math.min(i + BATCH, codes.length), total: codes.length });
        }
      } catch {
        error = 'generic';
      }
      saving.delete(institutionId);
      setProgress(null);
      setAcceptState({ error, imported: imported.created || imported.updated || imported.failed ? imported : undefined });
      router.refresh();
    },
    [institutionId, locale, router],
  );
  // Nothing is ticked for a shared code (Politeknik, Kolej Komuniti): the admin picks this college's programmes.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(shared ? [] : rows.filter(acceptable).map((r) => r.found.code)));
  const [pageNo, setPageNo] = useState(1);
  const [detail, setDetail] = useState<ImportRow['found'] | null>(null);

  // While a read (or Syarat Khas for accepted programmes) is running, only a few numbers are asked for every few
  // seconds (pages read, panels left). The whole tab is loaded again once, when the reading ends, so the page stays
  // light and responsive meanwhile. Nothing is asked while the browser tab is hidden.
  const running = run?.status === 'running';
  const readingSpecial = special.some((s) => s.status === 'pending');
  const [live, setLive] = useState<ImportProgress | null>(null);
  const specialCodes = useMemo(() => [...new Set(special.map((s) => s.code))].join(','), [special]);
  useEffect(() => {
    if (!running && !readingSpecial) return;
    let asking = false;
    const ask = async () => {
      if (asking || document.hidden) return;
      asking = true;
      try {
        const res = await fetch(`/${locale}/admin/kemajuan-import?kod=${encodeURIComponent(code)}&program=${readingSpecial ? specialCodes : ''}`, { cache: 'no-store' });
        if (!res.ok) return;
        const now = (await res.json()) as ImportProgress;
        if ((running && now.run?.status !== 'running') || (!running && now.special.pending === 0)) {
          // Loaded again in full only now; if it still says reading (a moment early), the next tick asks again.
          router.refresh();
        } else setLive(now);
      } catch {
        // Asked again at the next tick.
      } finally {
        asking = false;
      }
    };
    const timer = setInterval(ask, running ? 3000 : 5000);
    return () => clearInterval(timer);
  }, [running, readingSpecial, specialCodes, code, locale, router]);
  const liveRun = running && live?.run?.status === 'running' ? live.run : null;
  const pagesRead = liveRun?.pagesRead ?? run?.pagesRead ?? 0;
  const currentCategory = liveRun?.currentCategory ?? run?.currentCategory ?? null;
  const categoryIndex = liveRun ? Math.max(1, (EpanduanCategories as readonly string[]).indexOf(liveRun.currentCategory ?? '') + 1) : (run?.categoryIndex ?? 1);
  // A read started on this device goes on by itself: everything new or changed becomes drafts.
  const done = run?.status === 'done';
  useEffect(() => {
    if (!done || shared || localStorage.getItem(autoKey(institutionId)) === null) return;
    const codes = rows.filter(acceptable).map((r) => r.found.code);
    // Started a moment later, so leaving at once (or React running effects twice in development) does not start it.
    const timer = setTimeout(() => {
      localStorage.removeItem(autoKey(institutionId));
      void accept(codes);
    }, 300);
    return () => clearTimeout(timer);
  }, [done, shared, institutionId, rows, accept]);
  // Accepted programmes always end up with their requirement drafts: when the tab opens (filling any left out by
  // an accept that was cut short), and when Syarat Khas has been read (untouched drafts take it in; edited drafts
  // are left alone).
  const wasReading = useRef(readingSpecial);
  const filledOnOpen = useRef(false);
  const [drafted, setDrafted] = useState<{ created: number; updated: number } | null>(null);
  useEffect(() => {
    const finished = wasReading.current && !readingSpecial;
    wasReading.current = readingSpecial;
    if (running || readingSpecial || accepting || (filledOnOpen.current && !finished)) return;
    filledOnOpen.current = true;
    refreshEpanduanDrafts(locale, institutionId)
      .then((r) => {
        if (r.created || r.updated) {
          setDrafted(r);
          router.refresh();
        }
      })
      .catch(() => null);
  }, [running, readingSpecial, accepting, locale, institutionId, router]);
  const specialTotal = live && !running ? live.special.pending + live.special.done + live.special.failed : special.length;
  const specialDone = live && !running ? live.special.done + live.special.failed : special.filter((s) => s.status !== 'pending').length;
  const specialByCode = useMemo(() => {
    const map = new Map<string, SpecialRequirement[]>();
    for (const s of special) map.set(s.code, [...(map.get(s.code) ?? []), s]);
    return map;
  }, [special]);
  const [jenprog, category] = (currentCategory ?? ':').split(':');

  const visible = useMemo(() => (filter === 'missing' ? [] : rows.filter((r) => r.status === filter)), [rows, filter]);
  const pickable = rows.filter(acceptable);
  const toggle = (codeValue: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(codeValue)) next.delete(codeValue);
      else next.add(codeValue);
      return next;
    });
  const chosen = pickable.filter((r) => picked.has(r.found.code));

  const status = !run
    ? m.never
    : run.status === 'running'
      ? format(m.running, { pages: pagesRead })
      : run.status === 'failed'
        ? format(m.failed, { reason: failureReason(run.error, m.reasons) })
        : format(m.lastRun, { when: run.when, pages: run.pagesRead, found: run.found });
  const s = m.steps;
  const toReview = counts.new + counts.changed;
  const finished = run?.status === 'done';
  const readStep: Step = {
    title: s.read,
    state: running ? 'current' : run?.status === 'failed' ? 'bad' : finished ? 'done' : 'current',
    body: (
      <>
        <p className={run?.status === 'failed' ? 'text-bad-ink' : undefined}>{status}</p>
        {running && currentCategory && (
          <div className="mt-2 flex flex-col gap-1.5">
            <Meter value={categoryIndex} max={run.categoryCount} label={m.running} />
            <p>{format(m.runningCategory, { category: categoryLabel(jenprog ?? '', category ?? '', m), n: categoryIndex, total: run.categoryCount })}</p>
          </div>
        )}
      </>
    ),
    action: (
      <form
        onSubmit={(event) => {
          if (!shared) localStorage.setItem(autoKey(institutionId), '1');
          onStart(event);
        }}
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="code" value={code} />
        <button type="submit" disabled={starting || running || accepting} className={buttonClass(run ? 'secondary' : 'primary', 'sm')}>
          <IconText icon={run ? 'rotate' : 'search'} busy={starting || running}>
            {run ? m.again : m.start}
          </IconText>
        </button>
      </form>
    ),
  };
  const reviewStep: Step = {
    title: s.review,
    state: !finished ? 'todo' : shared || toReview > 0 || accepting ? 'current' : 'done',
    body: !finished ? (
      <p>{s.reviewLater}</p>
    ) : shared ? (
      <p>{s.reviewShared}</p>
    ) : toReview + counts.missing === 0 ? (
      <p>{format(s.reviewNone, { n: rows.length })}</p>
    ) : (
      <p>{format(s.reviewSome, { new: counts.new, changed: counts.changed, missing: counts.missing })}</p>
    ),
  };
  const draftStep: Step = {
    title: s.drafts,
    state: progress || readingSpecial ? 'current' : finished && toReview === 0 && !shared ? 'done' : 'todo',
    body: progress ? (
      <div className="flex flex-col gap-1.5" role="status">
        <Meter value={progress.done} max={progress.total} label={m.title} />
        <p>{format(m.preparing, progress)}</p>
      </div>
    ) : readingSpecial ? (
      <div className="flex flex-col gap-1.5" role="status">
        <Meter value={specialDone} max={specialTotal} label={m.title} />
        <p>{format(m.readingSpecial, { done: specialDone, total: specialTotal })}</p>
        <p>{s.draftsWait}</p>
      </div>
    ) : (
      <p>{finished ? s.draftsReady : s.draftsLater}</p>
    ),
    action: finished ? (
      <Link href={`/${locale}/admin/institusi/${institutionId}?tab=program&status=draft`} className={buttonClass('secondary', 'sm')}>
        <IconText icon="arrowRight">{m.openReview}</IconText>
      </Link>
    ) : undefined,
  };

  // Nothing left to do: one line instead of the three steps (they come back while reading or when something changed).
  const settled = finished && !shared && toReview === 0 && !progress && !readingSpecial && !accepting;
  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const page = Math.min(pageNo, pages);
  const pageRows = visible.slice((page - 1) * PAGE, page * PAGE);
  const meta = (f: ImportRow['found']) =>
    [
      f.code,
      f.level ? levels[f.level] : f.levelText,
      f.durationSemesters ? format(m.semesters, { n: f.durationSemesters }) : null,
      f.necCode ? `NEC ${f.necCode}` : null,
      f.merit !== null ? format(m.meritShort, { value: f.merit.toFixed(2) }) : null,
      f.isStem ? m.flags.stem : null,
      f.isTvet ? m.flags.tvet : null,
      f.bumiputeraOnly ? m.flags.bumiputera : null,
      f.feeder ? m.flags.feeder : null,
      f.isNew ? m.flags.newProgramme : null,
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            {s.heading} <Chip>{code}</Chip>
          </h2>
          <Explain label={m.how}>{m.intro}</Explain>
        </div>
        {settled ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex min-w-0 flex-1 basis-[260px] items-start gap-2 text-sm">
              <AdminIcon name="checkCircle" size={18} className="mt-px shrink-0 text-ok" />
              <span>
                <span className="font-semibold">{format(s.settled, { when: run.when })}</span> <span className="text-muted">{format(s.settledBody, { n: rows.length })}</span>
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {readStep.action}
              {draftStep.action}
            </div>
          </div>
        ) : (
          <ImportSteps label={s.heading} steps={[readStep, reviewStep, draftStep]} />
        )}
        {!starting && startState.error && (
          <Callout tone="bad" role="alert">
            {t.errors[startState.error]}
          </Callout>
        )}
        {shared && <Callout tone="warn">{format(m.shared, { code })}</Callout>}
      </Card>

      {acceptState.imported && !accepting && (
        <Callout tone={acceptState.imported.failed ? 'warn' : 'ok'} role="status">
          <p className="font-semibold">{format(m.accepted, { created: acceptState.imported.created, updated: acceptState.imported.updated })}</p>
          {acceptState.imported.failures?.length ? (
            <details open>
              <summary className="cursor-pointer">{format(m.acceptedFailed, { failed: acceptState.imported.failed })}</summary>
              <ul className="list-disc pl-5 text-[13px]">
                {acceptState.imported.failures.map((f) => (
                  <li key={f.name}>
                    {f.name}: {t.errors[f.error]}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </Callout>
      )}
      {drafted && (
        <Callout tone="ok" role="status">
          {format(m.draftsRefreshed, { updated: drafted.updated, created: drafted.created })}
        </Callout>
      )}
      {!accepting && acceptState.error && (
        <Callout tone="bad" role="alert">
          {t.errors[acceptState.error]}
        </Callout>
      )}

      {run?.status === 'done' && rows.length === 0 && <EmptyState icon="search" text={m.empty} />}

      {/* When settled, the card above already says so. */}
      {rows.length > 0 && toReview + counts.missing === 0 && !shared && !settled && (
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          {format(s.sameOnly, { n: counts.same })}
          <Link href={`/${locale}/admin/institusi/${institutionId}?tab=program`} className="font-semibold text-info hover:underline">
            {s.openProgrammes}
          </Link>
        </p>
      )}

      {rows.length > 0 && (toReview + counts.missing > 0 || shared) && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void accept(chosen.map((r) => r.found.code));
          }}
          className="flex flex-col gap-3"
        >
          <div role="group" aria-label={m.columns.status} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {(['new', 'changed', 'missing'] as const).map((key) => {
              const n = counts[key];
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(key);
                    setPageNo(1);
                  }}
                  className={`inline-flex h-9 flex-none items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 ${
                    active ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-navy/30'
                  }`}
                >
                  {m.filters[key]}
                  <span className={`tabular-nums ${active ? 'text-white/70' : 'text-muted'}`}>{n}</span>
                </button>
              );
            })}
          </div>
          {counts.same > 0 && (
            <p className="text-[13px] text-muted">
              {format(s.sameToo, { n: counts.same })}{' '}
              <Link href={`/${locale}/admin/institusi/${institutionId}?tab=program`} className="font-semibold text-info hover:underline">
                {s.openProgrammes}
              </Link>
            </p>
          )}

          {filter === 'missing' ? (
            missing.length === 0 ? (
              <EmptyState done text={m.nothingMissing} />
            ) : (
              <>
                <p className="text-[13px] text-muted">{m.missingHint}</p>
                <ul className={listStyle.shell}>
                  {missing.map((p) => (
                    <li key={p.id} className={listStyle.row}>
                      <span className="min-w-0 truncate text-sm">
                        <RowLink href={`/${locale}/admin/program/${p.id}`}>{p.name}</RowLink> <span className="text-[13px] text-muted">{p.programCode}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : visible.length === 0 ? (
            <EmptyState done text={m.filters[filter] + ': 0'} />
          ) : (
            <>
              <div className="overflow-hidden rounded-[14px] border border-line bg-white">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-line bg-bg/60 text-[12px] font-semibold text-muted">
                    <tr>
                      <th scope="col" className="w-11 px-3 py-2.5">
                        <span className="sr-only">{m.columns.pick}</span>
                      </th>
                      <th scope="col" className="hidden w-[108px] px-2 py-2.5 md:table-cell">{s.code}</th>
                      <th scope="col" className="px-2 py-2.5">{s.name}</th>
                      <th scope="col" className="hidden w-[150px] px-2 py-2.5 lg:table-cell">{s.level}</th>
                      <th scope="col" className="w-[92px] px-2 py-2.5">{m.columns.status}</th>
                      <th scope="col" className="w-12 px-2 py-2.5">
                        <span className="sr-only">{m.details}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => {
                      const f = row.found;
                      const canPick = acceptable(row);
                      const on = canPick && picked.has(f.code);
                      return (
                        <tr key={f.code} className={`border-t border-[#edf0f5] align-top first:border-t-0 ${on ? 'bg-info-soft/50' : 'hover:bg-bg/60'}`}>
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              aria-label={`${m.columns.pick}: ${f.name}`}
                              checked={on}
                              disabled={!canPick}
                              onChange={() => toggle(f.code)}
                              className="mt-0.5 size-[18px] accent-navy disabled:opacity-30"
                            />
                          </td>
                          <td className="hidden px-2 py-2.5 font-mono text-[12.5px] text-muted md:table-cell">{f.code}</td>
                          <td className="px-2 py-2.5">
                            <p className="font-semibold leading-snug">{f.name}</p>
                            <p className="text-[12.5px] text-muted md:hidden">{f.code}</p>
                            {row.changes.length > 0 && (
                              <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-warn-ink">
                                <AdminIcon name="pencil" size={12} />
                                {format(m.changes, { fields: row.changes.map((c) => m.fields[c]).join(', ') })}
                              </p>
                            )}
                            {row.problem && (
                              <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-bad-ink">
                                <AdminIcon name="alert" size={12} />
                                {m.problems[row.problem]}
                              </p>
                            )}
                          </td>
                          <td className="hidden px-2 py-2.5 text-[13px] text-muted lg:table-cell">{f.level ? levels[f.level] : f.levelText}</td>
                          <td className="px-2 py-2.5">
                            <Chip tone={TONE[row.status]}>{m.status[row.status]}</Chip>
                          </td>
                          <td className="px-1 py-1.5">
                            <button type="button" onClick={() => setDetail(f)} aria-label={`${m.details}: ${f.name}`} className={`flex size-9 items-center justify-center rounded-[10px] text-navy hover:bg-navy/[0.06] ${focusRing}`}>
                              <AdminIcon name="chevronRight" size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} pageSize={PAGE} total={visible.length} href={(p) => () => setPageNo(p)} t={t.pagination} />
            </>
          )}

          {/* One bar for the choice and the action, kept in reach while scrolling the list. */}
          {pickable.length > 0 && (
            <div className="sticky bottom-[72px] z-10 flex items-center gap-2 rounded-[14px] bg-navy p-2.5 pl-4 text-white shadow-[0_8px_24px_rgba(20,39,71,0.22)] lg:bottom-4">
              <span className="flex-1 text-sm font-semibold tabular-nums">{format(t.programmes.publish.selected, { n: chosen.length })}</span>
              <button
                type="button"
                onClick={() => setPicked(new Set(chosen.length ? [] : pickable.map((r) => r.found.code)))}
                className="h-9 rounded-[10px] px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {chosen.length ? m.clear : m.selectAll}
              </button>
              <button type="submit" disabled={accepting || chosen.length === 0} className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-yellow px-4 text-sm font-bold text-navy hover:bg-yellow/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50">
                <IconText icon="check" busy={accepting}>
                  {format(m.accept, { n: chosen.length })}
                </IconText>
              </button>
            </div>
          )}
        </form>
      )}
      <Modal side open={!!detail} onClose={() => setDetail(null)} closeLabel={t.nav.close} title={detail?.name ?? ''} description={detail ? meta(detail) : undefined}>
        {detail && <FoundDetailsBody programme={detail} special={specialByCode.get(detail.code) ?? []} m={m} />}
      </Modal>
      <p className="text-[12px] text-muted">{m.source}</p>
    </div>
  );
}

/** The stored failure ("unavailable: ePanduan answered 503") in plain words for the admin. */
function failureReason(error: string | null, reasons: Dictionary['admin']['institutions']['import']['reasons']): string {
  const kind = error?.split(':')[0];
  if (kind === 'layout_changed') return reasons.layout;
  if (kind === 'unavailable') return reasons.unavailable;
  if (kind === 'empty') return reasons.empty;
  if (kind === 'stopped') return reasons.stopped;
  return reasons.other;
}
