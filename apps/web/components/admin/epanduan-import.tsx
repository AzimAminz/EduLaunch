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
import { FoundDetails, categoryLabel } from './epanduan-details';
import { AdminIcon } from './icons';
import { Callout, Card, Chip, EmptyState, Explain, IconText, IconTile, RowLink, buttonClass, listStyle, type Tone } from './ui';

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

type Filter = 'all' | ImportStatus | 'missing';
const STEP = 25;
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
  const [filter, setFilter] = useState<Filter>(counts.new && !counts.changed ? 'new' : counts.changed && !counts.new ? 'changed' : 'all');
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
      setFilter('all');
      setAcceptState({ error, imported: imported.created || imported.updated || imported.failed ? imported : undefined });
      router.refresh();
    },
    [institutionId, locale, router],
  );
  // Nothing is ticked for a shared code (Politeknik, Kolej Komuniti): the admin picks this college's programmes.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(shared ? [] : rows.filter(acceptable).map((r) => r.found.code)));
  const [shown, setShown] = useState(STEP);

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

  const visible = useMemo(() => (filter === 'all' || filter === 'missing' ? rows : rows.filter((r) => r.status === filter)), [rows, filter]);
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

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center gap-3.5">
          <IconTile icon={running ? 'spinner' : run?.status === 'failed' ? 'alert' : run ? 'check' : 'search'} tone={run?.status === 'failed' ? 'bad' : running ? 'info' : run ? 'ok' : 'idle'} />
          <div className="min-w-0 flex-1 basis-[220px]" role={running ? 'status' : undefined}>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              {m.title} <Chip>{code}</Chip>
            </h2>
            <p className={`text-sm ${run?.status === 'failed' ? 'text-bad-ink' : 'text-muted'}`}>{status}</p>
          </div>
          <form
            onSubmit={(event) => {
              if (!shared) localStorage.setItem(autoKey(institutionId), '1');
              onStart(event);
            }}
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code" value={code} />
            <button type="submit" disabled={starting || running || accepting} className={buttonClass(run ? 'secondary' : 'primary')}>
              <IconText icon={run ? 'rotate' : 'search'} busy={starting || running}>
                {run ? m.again : m.start}
              </IconText>
            </button>
          </form>
        </div>
        {running && currentCategory && (
          <div className="flex flex-col gap-1.5">
            <Meter value={categoryIndex} max={run.categoryCount} label={m.running} />
            <p className="text-[13px] text-muted">{format(m.runningCategory, { category: categoryLabel(jenprog ?? '', category ?? '', m), n: categoryIndex, total: run.categoryCount })}</p>
          </div>
        )}
        {progress && (
          <div className="flex flex-col gap-1.5" role="status">
            <Meter value={progress.done} max={progress.total} label={m.title} />
            <p className="text-[13px] text-muted">{format(m.preparing, progress)}</p>
          </div>
        )}
        {!progress && readingSpecial && (
          <div className="flex flex-col gap-1.5" role="status">
            <Meter value={specialDone} max={specialTotal} label={m.title} />
            <p className="text-[13px] text-muted">{format(m.readingSpecial, { done: specialDone, total: specialTotal })}</p>
          </div>
        )}
        {!starting && startState.error && (
          <Callout tone="bad" role="alert">
            {t.errors[startState.error]}
          </Callout>
        )}
        {shared && <Callout tone="warn">{format(m.shared, { code })}</Callout>}
        <Explain label={m.how}>{m.intro}</Explain>
      </Card>

      {acceptState.imported && !accepting && (
        <Callout
          tone={acceptState.imported.failed ? 'warn' : 'ok'}
          role="status"
          action={
            <Link href={`/${locale}/admin/institusi/${institutionId}?tab=program&status=draft`} className={buttonClass('secondary', 'sm')}>
              {m.openReview}
            </Link>
          }
        >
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

      {rows.length > 0 && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void accept(chosen.map((r) => r.found.code));
          }}
          className="flex flex-col gap-3"
        >
          <div role="group" aria-label={m.columns.status} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {(['all', 'new', 'changed', 'same', 'missing'] as const).map((key) => {
              const n = key === 'all' ? rows.length : counts[key];
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(key);
                    setShown(STEP);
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
            <ul className={listStyle.shell}>
              {visible.slice(0, shown).map((row) => {
                const f = row.found;
                const canPick = acceptable(row);
                const on = canPick && picked.has(f.code);
                return (
                  <li key={f.code} className={`flex items-start gap-3 border-t border-[#edf0f5] px-4 py-3 transition-colors duration-150 first:border-t-0 ${on ? 'bg-info-soft/50' : ''}`}>
                    <span className="-m-2 flex size-10 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={`${m.columns.pick}: ${f.name}`}
                        checked={on}
                        disabled={!canPick}
                        onChange={() => toggle(f.code)}
                        className="size-[18px] accent-navy disabled:opacity-30"
                      />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 text-[15px] font-semibold leading-snug lg:text-sm">{f.name}</p>
                        <Chip tone={TONE[row.status]}>{m.status[row.status]}</Chip>
                      </div>
                      <p className="text-[13px] text-muted">
                        {[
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
                          .join(' · ')}
                      </p>
                      {row.changes.length > 0 && (
                        <p className="flex items-center gap-1.5 text-[13px] text-warn-ink">
                          <AdminIcon name="pencil" size={13} />
                          {format(m.changes, { fields: row.changes.map((c) => m.fields[c]).join(', ') })}
                        </p>
                      )}
                      {row.problem && (
                        <p className="flex items-center gap-1.5 text-[13px] text-bad-ink">
                          <AdminIcon name="alert" size={13} />
                          {m.problems[row.problem]}
                        </p>
                      )}
                      <FoundDetails programme={f} special={specialByCode.get(f.code) ?? []} m={m} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {filter !== 'missing' && visible.length > shown && (
            <button type="button" onClick={() => setShown(shown + STEP)} className={`${buttonClass('secondary')} self-center`}>
              <IconText icon="chevronDown">{format(m.showMore, { n: Math.min(STEP, visible.length - shown) })}</IconText>
            </button>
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
