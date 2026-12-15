'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useFormAction } from '@/components/ui/use-form-action';
import type { ProspectusRun } from '@/lib/admin/api';
import { uploadProspectus, type ProspectusState } from '@/lib/admin/prospectus-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { Callout, Chip, IconText, IconTile, buttonClass, fieldClass } from './ui';

type T = Dictionary['admin']['institutions']['prospectus'];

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

  const [fileName, setFileName] = useState('');

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="institutionId" value={institutionId} />
        <div className="grid gap-4 md:grid-cols-2">
          <label className="relative flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] border-[1.5px] border-dashed border-[#9aa3b2] px-4 py-5 text-center hover:border-navy hover:bg-bg focus-within:ring-2 focus-within:ring-info/50">
            <AdminIcon name={fileName ? 'draft' : 'upload'} size={22} className={fileName ? 'text-ok' : 'text-muted'} />
            <span className="max-w-full truncate text-sm font-semibold">{fileName || t.choose}</span>
            <span className="text-[13px] text-muted">{t.fileHint}</span>
            <input name="file" type="file" accept="application/pdf" required aria-label={t.file} onChange={(e) => setFileName(e.target.files?.[0]?.name ?? '')} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.sourceUrl}
              <input name="sourceUrl" type="url" placeholder="https://" title={t.sourceUrlHint} className={fieldClass} />
            </label>
            <button type="submit" disabled={pending || running} className={`${buttonClass('primary')} self-start`}>
              <IconText icon="sparkle" busy={pending}>
                {pending ? t.uploading : t.upload}
              </IconText>
            </button>
          </div>
        </div>
        {state.error && !pending && (
          <Callout tone="bad" role="alert">
            {t.errors[state.error]}
          </Callout>
        )}
      </form>

      {run && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex items-center gap-3">
            <IconTile icon={running ? 'spinner' : run.status === 'failed' ? 'alert' : 'check'} tone={running ? 'info' : run.status === 'failed' ? 'bad' : 'ok'} />
            <div className="min-w-0 flex-1" role="status">
              <p className="truncate text-sm font-semibold">
                {run.fileName}
                {run.sourceUrl && (
                  <a href={run.sourceUrl} target="_blank" rel="noreferrer" className="ml-2 text-[13px] text-info hover:underline">
                    {t.source}
                  </a>
                )}
              </p>
              <p className={`text-[13px] ${run.status === 'failed' ? 'text-bad-ink' : 'text-muted'}`}>
                {running ? format(t.running, { read: run.pagesRead, pages: run.pages }) : run.status === 'failed' ? (run.error === 'model_unavailable' ? t.modelUnavailable : t.failed) : format(t.done, { found: run.found, read: run.pagesRead, pages: run.pages })}
              </p>
            </div>
          </div>
          {run.programmes.length > 0 && (
            <ul className="flex flex-col">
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
                  <li key={`${p.page}-${p.name}`} className="flex items-start justify-between gap-4 border-t border-[#edf0f5] py-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-sm font-semibold">{p.name}</p>
                      <p className="text-[13px] text-muted">
                        {[levels[p.level] ?? p.level, p.durationSemesters ? format(t.semesters, { n: p.durationSemesters }) : null, format(t.page, { n: p.page })].filter(Boolean).join(' · ')}
                      </p>
                      <blockquote className="text-[13px] italic text-muted">“{p.quote}”</blockquote>
                    </div>
                    {inCatalogue ? (
                      <Chip tone="ok" icon="check">
                        {t.inCatalogue}
                      </Chip>
                    ) : (
                      <Link href={href} className={buttonClass('secondary', 'sm')}>
                        <IconText icon="plus">{t.add}</IconText>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
