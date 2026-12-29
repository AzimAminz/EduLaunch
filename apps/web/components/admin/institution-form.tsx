'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EpanduanInstitutions, InstitutionTypes, MalaysianStates } from '@edulaunch/contracts';
import { saveInstitution, type AdminFormState } from '@/lib/admin/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { FormAlert, TextField } from '@/components/auth/fields';
import { Dropdown } from '@/components/ui/dropdown';
import { afterForm3Source } from '@/lib/admin/after-form3';
import { useFormAction } from '@/components/ui/use-form-action';
import { toast } from './toast';
import { IconText, buttonClass } from './ui';

export interface InstitutionValues {
  id: string;
  name: string;
  shortName: string | null;
  type: string;
  state: string | null;
  websiteUrl: string | null;
  epanduanCode: string | null;
}

/**
 * Add an institution (it then opens on its profile) or correct its details.
 * Institutions are reference data: saved directly, no second-admin review.
 */
export function InstitutionForm({ locale, t, noMatches, values, onCancel, cancelHref }: { locale: Locale; t: Dictionary['admin']; noMatches: string; values?: InstitutionValues; onCancel?: () => void; cancelHref?: string }) {
  const i = t.institutions;
  const [type, setType] = useState(values?.type ?? '');
  const [state, setState] = useState(values?.state ?? '');
  const [epanduanCode, setEpanduanCode] = useState(values?.epanduanCode ?? '');
  const [result, onSubmit, pending] = useFormAction<AdminFormState>(async (prev, form) => {
    const next = await saveInstitution(prev, form);
    // Said here, not by the form: the saved values give the form a new key, so it starts again.
    if (next?.savedAt) toast(i.saved);
    return next;
  }, {});
  const fieldError = (name: string) => {
    const key = result.fieldErrors?.[name] as keyof typeof i.errors | undefined;
    return key && !pending ? i.errors[key] : undefined;
  };
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {values && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="state" value={state} />
      <input type="hidden" name="epanduanCode" value={epanduanCode} />
      <FormAlert>{!pending && result.error ? t.errors[result.error] : undefined}</FormAlert>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TextField name="name" label={i.name} placeholder={i.namePlaceholder} defaultValue={values?.name} maxLength={160} error={fieldError('name')} />
        <TextField name="shortName" label={i.shortName} placeholder={i.shortNamePlaceholder} defaultValue={values?.shortName ?? ''} maxLength={20} />
      </div>
      {/* An institution from ePanduan takes its type from its code and its states from its programmes' campuses. */}
      {epanduanCode && epanduanCode !== 'OP' ? (
        <p className="rounded-[12px] bg-info-soft px-3 py-2.5 text-[13px] text-info-ink">{i.addPage.campusFromEpanduan}</p>
      ) : (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Dropdown
            label={i.type}
            value={type}
            onChange={setType}
            options={InstitutionTypes.map((x) => ({ value: x, label: i.types[x] }))}
            placeholder={i.typePlaceholder}
            noMatchesLabel={noMatches}
            searchable={false}
            invalid={!!fieldError('type')}
          />
          {fieldError('type') && <p className="text-[13px] text-bad-ink">{fieldError('type')}</p>}
        </div>
        <Dropdown label={i.addPage.mainCampus} value={state} onChange={setState} options={MalaysianStates.map((x) => ({ value: x, label: x }))} placeholder={i.statePlaceholder} noMatchesLabel={noMatches} />
      </div>
      )}
      <TextField name="websiteUrl" label={i.website} placeholder={i.websitePlaceholder} defaultValue={values?.websiteUrl ?? ''} inputMode="url" error={fieldError('websiteUrl')} />
      {/* KPM's schools and Kolej Vokasional are not in ePanduan; they have an import of their own. */}
      {!afterForm3Source(type) && (
      <div className="flex flex-col gap-2">
        <Dropdown
          label={i.epanduanCode}
          value={epanduanCode}
          onChange={setEpanduanCode}
          options={[{ value: '', label: i.epanduanNone }, ...EpanduanInstitutions.map((x) => ({ value: x.code, label: `${x.code} · ${x.name}`, keywords: [x.name] }))]}
          placeholder={i.epanduanPlaceholder}
          noMatchesLabel={noMatches}
        />
        <p className="text-[13px] text-muted">{i.epanduanHint}</p>
      </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass('primary')}>
          <IconText icon="save" busy={pending}>
            {i.save}
          </IconText>
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonClass('secondary')}>
            <IconText icon="x">{i.cancel}</IconText>
          </button>
        )}
        {cancelHref && (
          <Link href={cancelHref} className={buttonClass('secondary')}>
            {i.cancel}
          </Link>
        )}
      </div>
    </form>
  );
}
