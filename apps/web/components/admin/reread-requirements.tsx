'use client';

import Link from 'next/link';
import { rereadFromEpanduan, type AdminFormState } from '@/lib/admin/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { format } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { IconText, IconTile, buttonClass } from './ui';

/**
 * "Read requirements again from ePanduan": after the reader improves, requirements read by the old one are read
 * again into drafts (published ones get a new version; untouched drafts are refilled). Nothing is published; the
 * drafts wait in the programme list to be published. With `institutionId`, only that institution's programmes.
 */
export function RereadRequirements({ locale, t, errors, institutionId }: { locale: Locale; t: Dictionary['admin']['dataGaps']['reread']; errors: Dictionary['admin']['errors']; institutionId?: string }) {
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(rereadFromEpanduan, {});
  const r = state.reread;
  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-white px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon="rotate" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-sm font-semibold">{t.title}</h2>
            <p className="text-[13px] text-muted">{t.intro}</p>
          </div>
        </div>
        <form onSubmit={onSubmit} className="shrink-0">
          <input type="hidden" name="locale" value={locale} />
          {institutionId && <input type="hidden" name="institutionId" value={institutionId} />}
          <button type="submit" disabled={pending} className={buttonClass('secondary', 'sm')}>
            <IconText icon="rotate" busy={pending}>
              {pending ? t.running : t.button}
            </IconText>
          </button>
        </form>
      </div>
      {!pending && state.error && (
        <p role="alert" className="text-[13px] text-bad-ink">
          {errors[state.error]}
        </p>
      )}
      {!pending && r && (
        <div role="status" className="flex flex-col gap-2 rounded-[12px] bg-ok-soft px-4 py-3 text-[13px] text-ok-ink">
          <p className="flex items-start gap-2">
            <AdminIcon name="check" size={16} className="mt-0.5 shrink-0" />
            <span>{format(t.done, { programmes: r.programmes, created: r.created, refilled: r.refilled, same: r.same })}</span>
          </p>
          {(r.created > 0 || r.refilled > 0) && (
            <Link href={`/${locale}/admin/program?syarat=ubah${institutionId ? `&institusi=${institutionId}` : ''}`} className="self-start font-semibold underline">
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
