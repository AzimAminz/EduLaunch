'use client';

import { useState } from 'react';
import { FormAlert } from '@/components/auth/fields';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { announceResults, removeResultRelease, type ResultReleaseState } from '@/lib/engagement/result-release-actions';
import type { Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { IconText, buttonClass, fieldClass, iconButtonClass } from './ui';

type T = Dictionary['admin']['resultReleases'];

/** "New announcement": exam, exam year, the date results come out, and the official page saying so, in a dialog. */
export function NewResultRelease({ t, cancel, defaultYear }: { t: T; cancel: string; defaultYear: number }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormAction<ResultReleaseState>(async (previous, form) => {
    const result = await announceResults(previous, form);
    if (!result.error) {
      toast(t.saved);
      setOpen(false);
    }
    return result;
  }, {});
  const label = 'flex min-w-0 flex-col gap-1.5 text-sm font-semibold';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass('primary')}>
        <IconText icon="plus">{t.newTitle}</IconText>
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        busy={pending}
        icon={<AdminIcon name="bell" size={20} />}
        title={t.newTitle}
        description={t.intro}
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={buttonClass('secondary')}>
              {cancel}
            </button>
            <button type="submit" form="result-release" disabled={pending} className={buttonClass('primary')}>
              <IconText icon="save" busy={pending}>
                {pending ? t.saving : t.save}
              </IconText>
            </button>
          </>
        }
      >
        <form id="result-release" key={state.savedAt ?? 'new'} onSubmit={onSubmit} className="flex flex-col gap-4">
          <FormAlert>{state.error && !pending ? t.errors[state.error] : undefined}</FormAlert>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              {t.exam}
              <select name="exam" required defaultValue="spm" className={fieldClass}>
                {(['spm', 'stpm', 'matriculation'] as const).map((e) => (
                  <option key={e} value={e}>
                    {t.exams[e]}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {t.examYear}
              <input name="examYear" type="number" required min={defaultYear - 2} max={defaultYear + 1} defaultValue={defaultYear} className={fieldClass} />
            </label>
          </div>
          <label className={label}>
            {t.releaseDate}
            <input name="releaseDate" type="date" required className={fieldClass} />
            <span className="text-[13px] font-normal text-muted">{t.releaseDateHint}</span>
          </label>
          <label className={label}>
            {t.sourceUrl}
            <input name="sourceUrl" type="url" required placeholder="https://" className={fieldClass} />
          </label>
        </form>
      </Modal>
    </>
  );
}

/** Removes an announcement not sent yet, after a confirm. */
export function RemoveResultRelease({ id, name, cancel, t }: { id: string; name: string; cancel: string; t: T }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormAction<ResultReleaseState>(async (previous, form) => {
    const result = await removeResultRelease(previous, form);
    if (!result.error) toast(t.removed);
    return result;
  }, {});
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${t.remove}: ${name}`} title={t.remove} className={`${iconButtonClass} text-bad-ink hover:bg-bad-soft`}>
        <AdminIcon name="trash" size={16} />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        alert
        busy={pending}
        tone="danger"
        icon={<AdminIcon name="trash" size={20} />}
        title={`${t.remove}: ${name}?`}
        description={t.removeHint}
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={buttonClass('secondary')} data-autofocus>
              {cancel}
            </button>
            <button type="submit" form={`remove-${id}`} disabled={pending} className={buttonClass('dangerSolid')}>
              <IconText icon="trash" busy={pending}>
                {pending ? t.removing : t.remove}
              </IconText>
            </button>
          </>
        }
      >
        <FormAlert>{state.error && !pending ? t.errors[state.error] : undefined}</FormAlert>
        <form id={`remove-${id}`} onSubmit={onSubmit} hidden>
          <input type="hidden" name="id" value={id} />
        </form>
      </Modal>
    </>
  );
}
