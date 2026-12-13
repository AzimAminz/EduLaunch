'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useFormAction } from '@/components/ui/use-form-action';
import type { ProspectusRun } from '@/lib/admin/api';
import { uploadProspectus, type ProspectusState } from '@/lib/admin/prospectus-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['admin']['institutions']['prospectus'];

const field = 'h-11 w-full rounded-[12px] border border-line bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40';

/** Upload a prospectus PDF, follow the reading, and add what it found through the normal programme form. */
export function ProspectusPanel({
  locale,
  institutionId,
  run,
  existing,
  levels,
  t,
}: {
  locale: string;
  institutionId: string;
  run: ProspectusRun | null;
  /** Lower-cased names of programmes this institution already has in the catalogue. */
  existing: string[];
  levels: Record<string, string>;
  t: T;
}) {
  const router = useRouter();
  const [state, onSubmit, pending] = useFormAction<ProspectusState>(uploadProspectus, {});
  const running = run?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [running, router]);
  const known = new Set(existing);
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="institutionId" value={institutionId} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t.file}
          <input name="file" type="file" accept="application/pdf" required className="text-sm file:mr-3 file:h-10 file:rounded-[10px] file:border file:border-line file:bg-white file:px-3 file:font-semibold" />
          <span className="text-[12px] font-normal text-muted">{t.fileHint}</span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t.sourceUrl}
          <input name="sourceUrl" type="url" placeholder="https://" className={field} />
          <span className="text-[12px] font-normal text-muted">{t.sourceUrlHint}</span>
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending || running} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
            {pending ? t.uploading : t.upload}
          </button>
          {state.error && (
            <p role="alert" className="text-sm font-semibold text-[#9c302b]">
              {t.errors[state.error]}
            </p>
          )}
          {state.started && !state.error && (
            <p role="status" className="text-sm font-semibold text-[#145c3b]">
              {t.started}
            </p>
          )}
        </div>
      </form>

      {run && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <p className="text-sm">
            <span className="font-semibold">{run.fileName}</span>
            {run.sourceUrl && (
              <>
                {' · '}
                <a href={run.sourceUrl} target="_blank" rel="noreferrer" className="text-[#2f5bd3] hover:underline">
                  {t.source}
                </a>
              </>
            )}
          </p>
          {run.status === 'running' && (
            <p role="status" className="text-sm text-muted">
              {format(t.running, { read: run.pagesRead, pages: run.pages })}
            </p>
          )}
          {run.status === 'failed' && (
            <p role="alert" className="text-sm font-semibold text-[#9c302b]">
              {run.error === 'model_unavailable' ? t.modelUnavailable : t.failed}
            </p>
          )}
          {run.status === 'done' && <p className="text-sm text-muted">{format(t.done, { found: run.found, read: run.pagesRead, pages: run.pages })}</p>}
          {run.programmes.length > 0 && (
            <ul className="flex flex-col divide-y divide-line">
              {run.programmes.map((p) => {
                const inCatalogue = known.has(norm(p.name));
                const href = `/${locale}/admin/program/baharu?${new URLSearchParams({
                  institusi: institutionId,
                  nama: p.name,
                  tahap: p.level,
                  ...(p.durationSemesters ? { tempoh: String(p.durationSemesters) } : {}),
                  ...(run.sourceUrl ? { sumber: run.sourceUrl } : {}),
                })}`;
                return (
                  <li key={`${p.page}-${p.name}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-[15px] font-semibold">{p.name}</p>
                      <p className="text-[12px] text-muted">
                        {[levels[p.level] ?? p.level, p.durationSemesters ? format(t.semesters, { n: p.durationSemesters }) : null, format(t.page, { n: p.page })].filter(Boolean).join(' · ')}
                      </p>
                      <blockquote className="border-l-2 border-line pl-3 text-[13px] text-muted">{p.quote}</blockquote>
                    </div>
                    {inCatalogue ? (
                      <span className="shrink-0 rounded-full bg-bg px-2.5 py-1 text-[12px] font-semibold text-muted">{t.inCatalogue}</span>
                    ) : (
                      <Link href={href} className="inline-flex h-10 shrink-0 items-center rounded-[10px] border border-line bg-white px-3 text-sm font-semibold hover:bg-bg">
                        {t.add}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <p className="text-[12px] text-muted">{t.note}</p>
    </div>
  );
}
