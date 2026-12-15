'use client';

import { useState } from 'react';
import { InstitutionSourceKinds } from '@edulaunch/contracts';
import { addInstitutionSource, removeInstitutionSource, type AdminFormState } from '@/lib/admin/actions';
import type { InstitutionDetail } from '@/lib/admin/api';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { FormAlert, TextField } from '@/components/auth/fields';
import { Dropdown } from '@/components/ui/dropdown';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { IconText, IconTile, buttonClass, iconButtonClass } from './ui';
import { Toast } from './toast';

type T = Dictionary['admin'];

/** An institution's official sources: its website, then programme pages, prospectus PDFs, ePanduan and others. */
export function InstitutionSources({ locale, institution, t, noMatches }: { locale: Locale; institution: Pick<InstitutionDetail, 'id' | 'websiteUrl' | 'sources'>; t: T; noMatches: string }) {
  const i = t.institutions;
  const [kind, setKind] = useState('');
  const [added, onAdd, adding] = useFormAction<AdminFormState>(addInstitutionSource, {});
  const fieldError = (name: string) => {
    const key = added.fieldErrors?.[name] as keyof typeof i.sourceErrors | undefined;
    return key && !adding ? i.sourceErrors[key] : undefined;
  };

  return (
    <div className="flex flex-col gap-4">
      {!institution.websiteUrl && institution.sources.length === 0 ? (
        <p className="text-sm text-muted">{i.noSources}</p>
      ) : (
        <ul className="flex flex-col -mx-1 divide-y divide-[#edf0f5]">
          {institution.websiteUrl && <SourceRow kind={i.website} url={institution.websiteUrl} />}
          {institution.sources.map((s) => (
            <SourceRow key={s.id} kind={i.kinds[s.kind]} url={s.url} label={s.label}>
              <RemoveSource locale={locale} institutionId={institution.id} sourceId={s.id} t={t} />
            </SourceRow>
          ))}
        </ul>
      )}

      <Toast showKey={added.savedAt}>{i.saved}</Toast>
      {/* The key starts a fresh (folded) form after each source is added. */}
      <details key={added.savedAt ?? 0} className="group rounded-[12px] border border-line open:bg-bg">
        <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-[12px] px-4 text-sm font-semibold hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 [&::-webkit-details-marker]:hidden">
          <AdminIcon name="plus" size={16} />
          {i.addSource}
        </summary>
      <form onSubmit={onAdd} className="flex flex-col gap-3 p-4 pt-2">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={institution.id} />
        <input type="hidden" name="kind" value={kind} />
        <FormAlert>{!adding && added.error ? t.errors[added.error] : undefined}</FormAlert>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Dropdown
              label={i.kind}
              value={kind}
              onChange={setKind}
              options={InstitutionSourceKinds.map((k) => ({ value: k, label: i.kinds[k] }))}
              placeholder={i.kindPlaceholder}
              noMatchesLabel={noMatches}
              searchable={false}
              invalid={!!fieldError('kind')}
            />
            {fieldError('kind') && <p className="text-[13px] text-bad-ink">{fieldError('kind')}</p>}
          </div>
          <TextField name="url" label={i.url} placeholder={i.urlPlaceholder} inputMode="url" error={fieldError('url')} />
        </div>
        <TextField name="label" label={i.label} placeholder={i.labelPlaceholder} maxLength={120} />
        <button type="submit" disabled={adding} className={`${buttonClass('primary')} self-start`}>
          <IconText icon="plus" busy={adding}>
            {i.addSource}
          </IconText>
        </button>
      </form>
      </details>
    </div>
  );
}

function SourceRow({ kind, url, label, children }: { kind: string; url: string; label?: string | null; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-1 py-2.5">
      <IconTile icon="link" size="sm" />
      <div className="min-w-0 flex-1">
        <a href={url} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold hover:underline">
          {label || url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </a>
        <p className="truncate text-[13px] text-muted">{label ? `${kind} · ${url.replace(/^https?:\/\//, '')}` : kind}</p>
      </div>
      {children}
    </li>
  );
}

function RemoveSource({ locale, institutionId, sourceId, t }: { locale: Locale; institutionId: string; sourceId: string; t: T }) {
  const [result, onSubmit, pending] = useFormAction<AdminFormState>(removeInstitutionSource, {});
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={institutionId} />
      <input type="hidden" name="sourceId" value={sourceId} />
      {!pending && result.error && <span className="text-[13px] text-bad-ink">{t.errors[result.error]}</span>}
      <button type="submit" disabled={pending} aria-label={t.institutions.removeSource} title={t.institutions.removeSource} className={`${iconButtonClass} text-bad-ink hover:bg-bad-soft`}>
        <AdminIcon name={pending ? 'spinner' : 'trash'} size={16} />
      </button>
    </form>
  );
}
