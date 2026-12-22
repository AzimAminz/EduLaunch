'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EpanduanInstitutions, InstitutionTypes, MalaysianStates, SharedEpanduanCodes } from '@edulaunch/contracts';
import { saveInstitution, type AdminFormState } from '@/lib/admin/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { FormAlert, TextField } from '@/components/auth/fields';
import { Dropdown } from '@/components/ui/dropdown';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon, type AdminIconName } from './icons';
import { IconText, buttonClass } from './ui';

type Source = 'epanduan' | 'other';
/** Types an institution outside ePanduan usually is; polytechnics and community colleges are all in ePanduan. */
const OTHER_TYPES = ['private_university', 'private_college', 'skills_institute', 'matriculation_college', 'vocational_college', 'public_university'] as const;

/**
 * Adding an institution starts with one question: is it in ePanduan? If it is, the admin only picks it; its name, code
 * and type come from the list, and its campuses (so its states) come with its programmes when they are imported. If
 * it is not, a short form: name, type, and the state of its main campus (other campuses are written per programme).
 */
export function AddInstitution({ locale, t, noMatches, taken }: { locale: Locale; t: Dictionary['admin']; noMatches: string; taken: string[] }) {
  const i = t.institutions;
  const a = i.addPage;
  const [source, setSource] = useState<Source | null>(null);
  const [code, setCode] = useState('');
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const [result, onSubmit, pending] = useFormAction<AdminFormState>(saveInstitution, {});
  const fieldError = (name: string) => {
    const key = result.fieldErrors?.[name] as keyof typeof i.errors | undefined;
    return key && !pending ? i.errors[key] : undefined;
  };
  // One institution per code, except the codes shared by many colleges (polytechnics, community colleges, MARA).
  const choices = EpanduanInstitutions.filter((x) => SharedEpanduanCodes.includes(x.code) || !taken.includes(x.code));
  const picked = EpanduanInstitutions.find((x) => x.code === code);
  const shared = !!picked && SharedEpanduanCodes.includes(picked.code);
  // MARA colleges are of several kinds, so only they still ask for a type.
  const needsType = source === 'other' || picked?.code === 'OP';

  const choice = (value: Source, icon: AdminIconName, title: string, body: string) => (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-[14px] border bg-white p-4 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy ${
        source === value ? 'border-navy ring-1 ring-navy' : 'border-line hover:border-navy/30'
      }`}
    >
      <input
        type="radio"
        name="source"
        value={value}
        checked={source === value}
        onChange={() => {
          setSource(value);
          setCode('');
          setType('');
        }}
        className="sr-only"
      />
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] ${source === value ? 'bg-navy text-white' : 'bg-bg text-navy'}`}>
        <AdminIcon name={icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{body}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-[720px] flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="epanduanCode" value={source === 'epanduan' ? code : ''} />
      <input type="hidden" name="type" value={needsType ? type : ''} />
      <input type="hidden" name="state" value={source === 'other' ? state : ''} />
      {source === 'epanduan' && picked && !shared && <input type="hidden" name="name" value={picked.name} />}
      <FormAlert>{!pending && result.error ? t.errors[result.error] : undefined}</FormAlert>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[15px] font-semibold">{a.question}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {choice('epanduan', 'building', a.inEpanduan, a.inEpanduanBody)}
          {choice('other', 'plus', a.notInEpanduan, a.notInEpanduanBody)}
        </div>
      </fieldset>

      {source === 'epanduan' && (
        <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-white p-4 sm:p-5">
          {choices.length === 0 ? (
            <p className="text-sm text-muted">{a.allAdded}</p>
          ) : (
            <Dropdown
              label={a.pick}
              value={code}
              onChange={(v) => {
                setCode(v);
                setType('');
              }}
              options={choices.map((x) => ({ value: x.code, label: x.shortName ? `${x.shortName} · ${x.name}` : x.name, keywords: [x.code, x.name, ...(x.shortName ? [x.shortName] : [])] }))}
              placeholder={a.pickPlaceholder}
              noMatchesLabel={noMatches}
              invalid={!!fieldError('name') && !shared}
            />
          )}
          {shared && <TextField name="name" label={a.collegeName} placeholder={a.collegeNamePlaceholder} maxLength={160} error={fieldError('name')} />}
          {picked && (
            <>
              {/* The university's own abbreviation is filled in; it can still be changed. */}
              <TextField key={picked.code} name="shortName" label={i.shortName} placeholder={i.shortNamePlaceholder} defaultValue={picked.shortName ?? ''} maxLength={20} />
              <TextField name="websiteUrl" label={i.website} placeholder={i.websitePlaceholder} inputMode="url" error={fieldError('websiteUrl')} />
              {needsType && <TypePicker t={t} value={type} onChange={setType} error={fieldError('type')} types={InstitutionTypes} />}
              <p className="flex items-start gap-2 rounded-[12px] bg-info-soft px-3 py-2.5 text-[13px] text-info-ink">
                <AdminIcon name="mapPin" size={15} className="mt-0.5 shrink-0" />
                {a.campusFromEpanduan}
              </p>
            </>
          )}
        </section>
      )}

      {source === 'other' && (
        <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-white p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <TextField name="name" label={i.name} placeholder={i.namePlaceholder} maxLength={160} error={fieldError('name')} />
            <TextField name="shortName" label={i.shortName} placeholder={i.shortNamePlaceholder} maxLength={20} />
          </div>
          <TypePicker t={t} value={type} onChange={setType} error={fieldError('type')} types={OTHER_TYPES} />
          <div className="flex flex-col gap-2">
            <Dropdown label={a.mainCampus} value={state} onChange={setState} options={MalaysianStates.map((x) => ({ value: x, label: x }))} placeholder={i.statePlaceholder} noMatchesLabel={noMatches} />
            <p className="text-[13px] text-muted">{a.mainCampusHint}</p>
          </div>
          <TextField name="websiteUrl" label={i.website} placeholder={i.websitePlaceholder} inputMode="url" error={fieldError('websiteUrl')} />
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {source && (
          <button type="submit" disabled={pending || (source === 'epanduan' && !picked)} className={buttonClass('primary')}>
            <IconText icon={source === 'epanduan' ? 'rotate' : 'save'} busy={pending}>
              {source === 'epanduan' ? a.saveAndImport : a.save}
            </IconText>
          </button>
        )}
        <Link href={`/${locale}/admin/institusi`} className={buttonClass('secondary')}>
          {i.cancel}
        </Link>
      </div>
    </form>
  );
}

/** The kind of institution as a short list of choices, each one tap. */
function TypePicker({ t, value, onChange, error, types }: { t: Dictionary['admin']; value: string; onChange: (v: string) => void; error?: string; types: readonly string[] }) {
  const names: Record<string, string> = t.institutions.types;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{t.institutions.type}</legend>
      <div className="flex flex-wrap gap-2">
        {types.map((x) => (
          <label key={x} className={`inline-flex h-9 cursor-pointer items-center rounded-full border px-3 text-[13px] font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy ${value === x ? 'border-navy bg-navy text-white' : 'border-line bg-white text-navy hover:border-navy/30'}`}>
            <input type="radio" name="typeChoice" value={x} checked={value === x} onChange={() => onChange(x)} className="sr-only" />
            {names[x] ?? x}
          </label>
        ))}
      </div>
      {error && <p className="text-[13px] text-bad-ink">{error}</p>}
    </fieldset>
  );
}
