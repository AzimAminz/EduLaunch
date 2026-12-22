'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useFormAction } from '@/components/ui/use-form-action';
import type { ProspectusRun } from '@/lib/admin/api';
import { uploadProspectus, type ProspectusState } from '@/lib/admin/prospectus-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { ImportSteps, type Step } from './import-steps';
import { Callout, Card, Chip, Explain, IconText, Pagination, buttonClass, fieldClass } from './ui';

type T = Dictionary['admin']['institutions']['prospectus'];
const PAGE = 20;

/**
 * Programmes of an institution that is not in ePanduan (a private university or college), read from its official
 * prospectus PDF: upload it with the page it is published on, the local AI reads it, then each programme it found is
 * added through the normal programme form. The same three numbered steps as an ePanduan import.
 */
export function ProspectusPanel({
  locale,
  institutionId,
  run,
  existing,
  levels,
  t,
  pagination,
  settingsHref,
  setCodeLabel,
}: {
  locale: string;
  institutionId: string;
  run: ProspectusRun | null;
  /** Lower-cased names of programmes this institution already has in the catalogue. */
  existing: string[];
  levels: Record<string, string>;
  t: T;
  pagination: Dictionary['admin']['pagination'];
  /** Tetapan, where an ePanduan code is set if the institution turns out to be in ePanduan (left out when it has one). */
  settingsHref?: string;
  setCodeLabel: string;
}) {
  const router = useRouter();
  const [state, onSubmit, pending] = useFormAction<ProspectusState>(uploadProspectus, {});
  const running = run?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [running, router]);
  const [fileName, setFileName] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const known = new Set(existing);
  const found = run?.programmes ?? [];
  const toAdd = found.filter((p) => !known.has(norm(p.name))).length;
  const s = t.steps;

  const steps: Step[] = [
    {
      title: s.upload,
      state: run ? 'done' : 'current',
      body: run ? (
        <p className="truncate">
          {run.fileName}
          {run.sourceUrl && (
            <a href={run.sourceUrl} target="_blank" rel="noreferrer" className="ml-1.5 text-info hover:underline">
              {t.source}
            </a>
          )}
        </p>
      ) : (
        <p>{s.uploadHint}</p>
      ),
    },
    {
      title: s.read,
      state: !run ? 'todo' : running ? 'current' : run.status === 'failed' ? 'bad' : 'done',
      body: !run ? (
        <p>{s.readLater}</p>
      ) : (
        <p className={run.status === 'failed' ? 'text-bad-ink' : undefined}>
          {running ? format(t.running, { read: run.pagesRead, pages: run.pages }) : run.status === 'failed' ? (run.error === 'model_unavailable' ? t.modelUnavailable : t.failed) : format(t.done, { found: run.found, read: run.pagesRead, pages: run.pages })}
        </p>
      ),
    },
    {
      title: s.add,
      state: !run || running || run.status === 'failed' ? 'todo' : toAdd > 0 ? 'current' : 'done',
      body: <p>{!run || running || run.status === 'failed' ? s.addLater : toAdd > 0 ? format(s.addSome, { n: toAdd }) : s.addNone}</p>,
    },
  ];

  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(pageNo, pages);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">{t.title}</h2>
          <Explain label={t.how}>{t.intro}</Explain>
        </div>
        <ImportSteps label={t.title} steps={steps} />
        {settingsHref && (
          <p className="text-[12.5px] text-muted">
            {s.inEpanduan}{' '}
            <Link href={settingsHref} className="font-semibold text-info hover:underline">
              {setCodeLabel}
            </Link>
          </p>
        )}
      </Card>

      <Card title={run ? s.uploadAgain : s.upload} icon="upload">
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
                <input name="sourceUrl" type="url" required pattern="https://.+" placeholder="https://" aria-describedby="prospectus-source-hint" className={fieldClass} />
                <span id="prospectus-source-hint" className="text-[12.5px] font-normal text-muted">
                  {t.sourceUrlHint}
                </span>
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
      </Card>

      {run && found.length > 0 && (
        <>
          <div className="overflow-hidden rounded-[14px] border border-line bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-line bg-bg/60 text-[12px] font-semibold text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5">{s.programme}</th>
                  <th scope="col" className="hidden w-[170px] px-2 py-2.5 md:table-cell">{s.level}</th>
                  <th scope="col" className="w-[150px] px-3 py-2.5 text-right">
                    <span className="sr-only">{t.add}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {found.slice((page - 1) * PAGE, page * PAGE).map((p) => {
                  const inCatalogue = known.has(norm(p.name));
                  const href = `/${locale}/admin/program/baharu?${new URLSearchParams({
                    institusi: institutionId,
                    nama: p.name,
                    tahap: p.level,
                    ...(p.durationSemesters ? { tempoh: String(p.durationSemesters) } : {}),
                    ...(run.sourceUrl ? { sumber: run.sourceUrl } : {}),
                  })}`;
                  return (
                    <tr key={`${p.page}-${p.name}`} className="border-t border-[#edf0f5] align-top first:border-t-0">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold leading-snug">{p.name}</p>
                        <p className="text-[12.5px] text-muted md:hidden">{levels[p.level] ?? p.level}</p>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] italic text-muted" title={p.quote}>
                          “{p.quote}” · {format(t.page, { n: p.page })}
                        </p>
                      </td>
                      <td className="hidden px-2 py-2.5 text-[13px] text-muted md:table-cell">
                        {[levels[p.level] ?? p.level, p.durationSemesters ? format(t.semesters, { n: p.durationSemesters }) : null].filter(Boolean).join(' · ')}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {inCatalogue ? (
                          <Chip tone="ok" icon="check">
                            {t.inCatalogue}
                          </Chip>
                        ) : (
                          <Link href={href} className={buttonClass('secondary', 'sm')}>
                            <IconText icon="plus">{t.add}</IconText>
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE} total={found.length} href={(n) => () => setPageNo(n)} t={pagination} />
        </>
      )}
    </div>
  );
}
