'use client';

import Link from 'next/link';
import { rereadFromEpanduan, type AdminFormState } from '@/lib/admin/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { format } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { IconText, buttonClass } from './ui';

/**
 * "Read requirements again from ePanduan": after the reader improves, requirements read by the old one are read
 * again into drafts (published ones get a new version; untouched drafts are refilled). Nothing is published; the
 * drafts go to the task inbox for another admin to approve.
 */
export function RereadRequirements({ locale, t, errors }: { locale: Locale; t: Dictionary['admin']['dataGaps']['reread']; errors: Dictionary['admin']['errors'] }) {
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(rereadFromEpanduan, {});
  const r = state.reread;
  return (
    <section className="flex flex-col gap-3 rounded-[8px] border border-line bg-white px-4 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 className="text-sm font-semibold">{t.title}</h2>
          <p className="text-[13px] text-muted">{t.intro}</p>
        </div>
        <form onSubmit={onSubmit} className="shrink-0">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" disabled={pending} className={buttonClass('secondary', 'sm')}>
            <IconText icon="rotate" busy={pending}>
              {pending ? t.running : t.button}
            </IconText>
          </button>
        </form>
      </div>
      {!pending && state.error && (
        <p role="alert" className="text-[13px] text-red">
          {errors[state.error]}
        </p>
      )}
      {!pending && r && (
        <div role="status" className="flex flex-col gap-2 rounded-[8px] bg-cream px-3 py-3 text-[13px]">
          <p className="flex items-start gap-2">
            <AdminIcon name="check" size={16} className="mt-0.5 shrink-0" />
            <span>{format(t.done, { programmes: r.programmes, created: r.created, refilled: r.refilled, same: r.same })}</span>
          </p>
          {(r.created > 0 || r.refilled > 0) && (
            <Link href={`/${locale}/admin/tugasan`} className="self-start font-semibold underline">
              {t.toInbox}
            </Link>
          )}
          {r.skipped.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold">{format(t.skipped, { count: r.skipped.length })}</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {r.skipped.map((s, i) => (
                  <li key={`${s.programId}-${i}`}>
                    <Link href={`/${locale}/admin/program/${s.programId}?tab=syarat`} className="underline">
                      {s.name}
                    </Link>{' '}
                    · {t.reasons[s.reason]}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
