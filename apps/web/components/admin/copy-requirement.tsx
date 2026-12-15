'use client';

import { useState } from 'react';
import { copyRequirementToProgrammes, type CopyRequirementState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { IconText, buttonClass } from './ui';

type T = Dictionary['admin']['requirement']['copy'];

/**
 * "Use for other programmes": the requirement's Syarat Am (or every line) copied into other programmes of the same
 * institution, each as a new draft that another admin reviews. Programmes with an open draft for the route are left.
 */
export function CopyRequirement({ locale, id, programmes, hasGeneral, t, errors }: { locale: Locale; id: string; programmes: Array<{ id: string; name: string }>; hasGeneral: boolean; t: T; errors: Dictionary['admin']['errors'] }) {
  const [state, onSubmit, pending] = useFormAction<CopyRequirementState>(copyRequirementToProgrammes, {});
  const [chosen, setChosen] = useState<string[]>([]);
  const names = new Map(programmes.map((p) => [p.id, p.name]));
  if (programmes.length === 0) return <p className="text-sm text-muted">{t.empty}</p>;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">{t.what}</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="part" value="general" defaultChecked={hasGeneral} disabled={!hasGeneral} className="mt-1 size-4 accent-navy" />
          <span>
            {t.part.general}
            <span className="block text-[12px] text-muted">{hasGeneral ? t.part.generalHint : t.part.noGeneral}</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="part" value="all" defaultChecked={!hasGeneral} className="mt-1 size-4 accent-navy" />
          <span>
            {t.part.all}
            <span className="block text-[12px] text-muted">{t.part.allHint}</span>
          </span>
        </label>
      </fieldset>
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1 text-sm font-semibold">{format(t.programmes, { count: chosen.length })}</legend>
        <ul className="flex max-h-[280px] flex-col gap-1 overflow-y-auto rounded-[12px] border border-line p-1.5">
          {programmes.map((p) => (
            <li key={p.id}>
              <label className="flex items-center gap-2 min-h-10 cursor-pointer rounded-[8px] px-2 py-1.5 text-sm hover:bg-bg">
                <input
                  type="checkbox"
                  name="programIds"
                  value={p.id}
                  checked={chosen.includes(p.id)}
                  className="size-4 accent-navy"
                  onChange={(e) => setChosen((c) => (e.target.checked ? [...c, p.id] : c.filter((x) => x !== p.id)))}
                />
                <span className="min-w-0 flex-1">{p.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {state.error && !pending && (
        <p role="alert" className="rounded-[12px] bg-bad-soft px-4 py-3 text-sm text-bad-ink">
          {errors[state.error as keyof typeof errors] ?? errors.generic}
        </p>
      )}
      {state.doneAt && !pending && (
        <div role="status" className="flex flex-col gap-1 rounded-[12px] bg-ok-soft px-4 py-3 text-sm text-ok-ink">
          <p className="font-semibold">{format(t.done, { count: state.created ?? 0 })}</p>
          {state.skipped?.map((s) => (
            <p key={s.programId} className="text-[13px]">
              {names.get(s.programId) ?? s.programId}: {t.skipped[s.reason]}
            </p>
          ))}
        </div>
      )}
      <button type="submit" disabled={pending || chosen.length === 0} className={`${buttonClass('primary')} self-start`}>
        <IconText icon="plus" busy={pending}>{pending ? t.copying : t.submit}</IconText>
      </button>
    </form>
  );
}
