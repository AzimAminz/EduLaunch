'use client';

import { useRef } from 'react';
import { useFormAction } from '@/components/ui/use-form-action';
import type { Dictionary } from '@/lib/i18n/locale';
import { announceResults, removeResultRelease, type ResultReleaseState } from '@/lib/engagement/result-release-actions';

type T = Dictionary['admin']['resultReleases'];

const field = 'h-11 w-full rounded-[12px] border border-line bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40';

/** Records one official release date: exam, exam year, the date results come out, and the official page saying so. */
export function ResultReleaseForm({ t, defaultYear }: { t: T; defaultYear: number }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, onSubmit, pending] = useFormAction<ResultReleaseState>(announceResults, {});
  return (
    <form
      ref={form}
      onSubmit={onSubmit}
      key={state.savedAt ?? 'new'}
      className="grid gap-4 rounded-[18px] bg-white p-5 sm:grid-cols-2 sm:p-6"
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {t.exam}
        <select name="exam" required defaultValue="spm" className={field}>
          {(['spm', 'stpm', 'matriculation'] as const).map((e) => (
            <option key={e} value={e}>
              {t.exams[e]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {t.examYear}
        <input name="examYear" type="number" required min={defaultYear - 2} max={defaultYear + 1} defaultValue={defaultYear} className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {t.releaseDate}
        <input name="releaseDate" type="date" required className={field} />
        <span className="text-[12px] font-normal text-muted">{t.releaseDateHint}</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {t.sourceUrl}
        <input name="sourceUrl" type="url" required placeholder="https://" className={field} />
        <span className="text-[12px] font-normal text-muted">{t.sourceUrlHint}</span>
      </label>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center self-start rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
          {pending ? t.saving : t.save}
        </button>
        {state.error && !pending && (
          <p role="alert" className="text-[13px] text-[#b33a35]">
            {t.errors[state.error]}
          </p>
        )}
        {state.savedAt && !pending && <p className="text-[13px] font-medium text-[#1f6b47]">{t.saved}</p>}
      </div>
    </form>
  );
}

/** Removes an announcement not sent yet. */
export function RemoveResultRelease({ id, t }: { id: string; t: T }) {
  const [state, onSubmit, pending] = useFormAction<ResultReleaseState>(removeResultRelease, {});
  return (
    <form onSubmit={onSubmit} className="inline-flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center rounded-[10px] border border-line bg-white px-4 text-sm font-semibold hover:bg-bg disabled:opacity-60">
        {pending ? t.removing : t.remove}
      </button>
      {state.error && !pending && (
        <span role="alert" className="text-[12px] text-[#b33a35]">
          {t.errors[state.error]}
        </span>
      )}
    </form>
  );
}
