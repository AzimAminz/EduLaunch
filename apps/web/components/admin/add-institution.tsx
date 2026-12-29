'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useSyncExternalStore } from 'react';
import { AfterForm3Institutions, EpanduanInstitutions, MalaysianStates, SharedEpanduanCodes } from '@edulaunch/contracts';
import { saveInstitution, type AdminFormState } from '@/lib/admin/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { FormAlert, TextField } from '@/components/auth/fields';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon, type AdminIconName } from './icons';
import { IconText, buttonClass, focusRing } from './ui';

type Step = 'ask' | 'epanduan' | 'form3' | 'other';
const noSubscribe = () => () => {};
type SharedCode = 'FB' | 'FC' | 'OP';
/** Types an institution outside ePanduan usually is; polytechnics and community colleges are all in ePanduan, schools and Kolej Vokasional have a choice of their own. */
const OTHER_TYPES = ['private_university', 'private_college', 'skills_institute', 'matriculation_college', 'public_university'] as const;
/** ePanduan lists every MARA programme under one code, and MARA runs institutions of several kinds. */
const MARA_TYPES = ['private_college', 'skills_institute', 'private_university'] as const;

/**
 * "Tambah institusi" as a short dialog in two steps. First one question: is it in ePanduan? If it is, the admin picks
 * it from the list (universities by name, then the three codes ePanduan shares between many colleges, each explained
 * in plain words); its name, code and type come with it, and its campuses (so its states) come with its programmes.
 * KPM's schools and Kolej Vokasional (after Form 3) are one tap each, so there is only ever one of either.
 * Anything else is a short form: name, type and the state of the main campus. The website is left for Tetapan.
 */
export function AddInstitution({ locale, t, noMatches, taken, names, startOpen = false }: { locale: Locale; t: Dictionary['admin']; noMatches: string; taken: string[]; names: string[]; startOpen?: boolean }) {
  const i = t.institutions;
  const a = i.addPage;
  const router = useRouter();
  const formId = useId();
  const [open, setOpen] = useState(startOpen);
  // The dialog renders into document.body, so one opened from the address (?tambah=1) waits until the page is in the browser.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [step, setStep] = useState<Step>('ask');
  const [code, setCode] = useState('');
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const [query, setQuery] = useState('');
  const [result, onSubmit, pending] = useFormAction<AdminFormState>(saveInstitution, {});
  const fieldError = (name: string) => {
    const key = result.fieldErrors?.[name] as keyof typeof i.errors | undefined;
    return key && !pending ? i.errors[key] : undefined;
  };

  const picked = EpanduanInstitutions.find((x) => x.code === code);
  const shared = !!picked && SharedEpanduanCodes.includes(picked.code);
  const isMara = picked?.code === 'OP';
  const needle = query.trim().toLocaleLowerCase(locale);
  const matches = (x: (typeof EpanduanInstitutions)[number], extra = '') => !needle || [x.code, x.name, x.shortName ?? '', extra].some((v) => v.toLocaleLowerCase(locale).includes(needle));
  const universities = EpanduanInstitutions.filter((x) => !SharedEpanduanCodes.includes(x.code) && matches(x));
  const sharedRows = EpanduanInstitutions.filter((x) => SharedEpanduanCodes.includes(x.code) && matches(x, a.shared[x.code as SharedCode].name));
  const after3 = step === 'form3' ? AfterForm3Institutions.find((x) => x.shortName === code) : undefined;
  const allTaken = EpanduanInstitutions.every((x) => SharedEpanduanCodes.includes(x.code) || taken.includes(x.code));

  const go = (next: Step) => {
    setStep(next);
    setCode('');
    setType('');
    setState('');
    setQuery('');
  };
  const close = () => {
    if (pending) return;
    setOpen(false);
    go('ask');
    // Opened from the address (?tambah=1): take it off, so a reload does not open it again.
    if (startOpen) router.replace(`/${locale}/admin/institusi`, { scroll: false });
  };

  const titles: Record<Step, [string, string]> = {
    ask: [i.add, a.question],
    epanduan: [a.pickTitle, a.pickHint],
    form3: [a.afterForm3Title, a.afterForm3Hint],
    other: [a.otherTitle, a.otherHint],
  };

  const back = (
    <button type="button" onClick={() => go(picked ? 'epanduan' : 'ask')} className={`inline-flex w-fit items-center gap-1.5 rounded-md text-[13px] font-semibold text-navy hover:underline ${focusRing}`}>
      <AdminIcon name="arrowLeft" size={14} />
      {a.back}
    </button>
  );

  const askChoice = (next: Step, icon: AdminIconName, title: string, body: string, autoFocus = false) => (
    <button
      type="button"
      onClick={() => go(next)}
      data-autofocus={autoFocus || undefined}
      className={`flex w-full items-center gap-3 rounded-[14px] border border-line bg-white p-4 text-left transition-colors duration-150 hover:border-navy/40 hover:bg-bg ${focusRing}`}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-blue text-navy">
        <AdminIcon name={icon} size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{body}</span>
      </span>
      <AdminIcon name="chevronRight" size={18} className="shrink-0 text-muted" />
    </button>
  );

  const pickRow = (x: (typeof EpanduanInstitutions)[number]) => {
    const isShared = SharedEpanduanCodes.includes(x.code);
    const done = !isShared && taken.includes(x.code);
    const label = isShared ? a.shared[x.code as SharedCode].name : x.name;
    const sub = isShared ? a.shared[x.code as SharedCode].body : x.shortName;
    return (
      <li key={x.code}>
        <button
          type="button"
          disabled={done}
          onClick={() => {
            setCode(x.code);
            setType('');
          }}
          className={`flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors duration-150 enabled:hover:bg-bg disabled:cursor-not-allowed ${focusRing}`}
        >
          <span className={`flex h-9 w-14 shrink-0 items-center justify-center rounded-[10px] text-[12px] font-bold ${done ? 'bg-bg text-muted' : 'bg-navy text-white'}`}>
            {isShared ? <AdminIcon name="building" size={16} /> : x.shortName}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={`truncate text-sm font-semibold ${done ? 'text-muted' : ''}`}>{label}</span>
            {sub && isShared && <span className="text-[12.5px] text-muted">{sub}</span>}
          </span>
          {done ? <span className="shrink-0 rounded-full bg-bg px-2 py-0.5 text-[12px] font-semibold text-muted">{a.alreadyAdded}</span> : <AdminIcon name="chevronRight" size={16} className="shrink-0 text-muted" />}
        </button>
      </li>
    );
  };

  const submitLabel = step === 'epanduan' ? a.saveAndImport : a.save;
  const footer = (
    <>
      <button type="button" onClick={close} disabled={pending} className={buttonClass('secondary')}>
        {i.cancel}
      </button>
      {(step === 'other' || after3 || (step === 'epanduan' && picked)) && (
        <button type="submit" form={formId} disabled={pending} className={buttonClass('primary')}>
          <IconText icon={step === 'epanduan' ? 'rotate' : 'save'} busy={pending}>
            {submitLabel}
          </IconText>
        </button>
      )}
    </>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass('primary')}>
        <IconText icon="plus">{i.add}</IconText>
      </button>
      <Modal open={open && inBrowser} onClose={close} busy={pending} wide title={titles[step][0]} description={titles[step][1]} icon={<AdminIcon name={step === 'other' ? 'plus' : 'building'} size={20} />} footer={footer}>
        <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="epanduanCode" value={step === 'epanduan' ? code : ''} />
          <input type="hidden" name="type" value={after3 ? after3.type : step === 'other' || isMara ? type : ''} />
          <input type="hidden" name="state" value={step === 'other' ? state : ''} />
          {step === 'epanduan' && picked && !shared && <input type="hidden" name="name" value={picked.name} />}
          {after3 && (
            <>
              <input type="hidden" name="name" value={after3.name} />
              <input type="hidden" name="shortName" value={after3.shortName} />
            </>
          )}
          <FormAlert>{!pending && result.error ? t.errors[result.error] : undefined}</FormAlert>

          {step === 'ask' && (
            <div className="flex flex-col gap-3">
              {askChoice('epanduan', 'building', a.inEpanduan, a.inEpanduanBody, true)}
              {askChoice('form3', 'programme', a.afterForm3, a.afterForm3Body)}
              {askChoice('other', 'plus', a.notInEpanduan, a.notInEpanduanBody)}
            </div>
          )}

          {step === 'epanduan' && !picked && (
            <div className="flex flex-col gap-3">
              {back}
              <label className="relative block">
                <span className="sr-only">{a.search}</span>
                <AdminIcon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={a.pickPlaceholder}
                  data-autofocus
                  className="h-11 w-full rounded-[12px] border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20"
                />
              </label>
              <div className="max-h-[300px] overflow-y-auto overscroll-contain rounded-[14px] border border-line p-1.5" data-lenis-prevent>
                {allTaken && !needle && <p className="px-2.5 py-2 text-[13px] text-muted">{a.allAdded}</p>}
                {universities.length > 0 && <ul className="flex flex-col">{universities.map(pickRow)}</ul>}
                {sharedRows.length > 0 && (
                  <>
                    <p className="px-2.5 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-wide text-muted">{a.sharedTitle}</p>
                    <ul className="flex flex-col">{sharedRows.map(pickRow)}</ul>
                  </>
                )}
                {universities.length === 0 && sharedRows.length === 0 && <p className="px-2.5 py-3 text-sm text-muted">{noMatches}</p>}
              </div>
            </div>
          )}

          {step === 'epanduan' && picked && (
            <div className="flex flex-col gap-4">
              {back}
              <div className="flex items-center gap-3 rounded-[14px] border border-navy/20 bg-blue/40 p-3">
                <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-[10px] bg-navy text-[12px] font-bold text-white">
                  {shared ? <AdminIcon name="building" size={16} /> : picked.shortName}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold">{shared ? a.shared[picked.code as SharedCode].name : picked.name}</span>
                  <span className="text-[12.5px] text-muted">{shared ? a.shared[picked.code as SharedCode].body : `${a.epanduanCode} ${picked.code}`}</span>
                </span>
              </div>
              {shared && <TextField name="name" label={a.collegeName} placeholder={a.collegeNamePlaceholders[picked.code as SharedCode]} maxLength={160} error={fieldError('name')} />}
              {/* The university's own abbreviation is filled in; it can still be changed. */}
              <TextField key={picked.code} name="shortName" label={i.shortName} placeholder={i.shortNamePlaceholder} defaultValue={picked.shortName ?? ''} maxLength={20} />
              {isMara && <TypePicker t={t} value={type} onChange={setType} error={fieldError('type')} types={MARA_TYPES} />}
              <p className="flex items-start gap-2 rounded-[12px] bg-info-soft px-3 py-2.5 text-[13px] text-info-ink">
                <AdminIcon name="mapPin" size={15} className="mt-0.5 shrink-0" />
                {a.campusFromEpanduan}
              </p>
            </div>
          )}

          {step === 'form3' && (
            <div className="flex flex-col gap-3">
              {back}
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{a.afterForm3Title}</legend>
                {AfterForm3Institutions.map((x) => {
                  const done = names.some((n) => n.trim().toLowerCase() === x.name.toLowerCase());
                  return (
                    <label key={x.shortName} className={`flex items-center gap-3 rounded-[14px] border p-3.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy ${done ? 'cursor-not-allowed border-line bg-bg' : code === x.shortName ? 'cursor-pointer border-navy bg-blue/40' : 'cursor-pointer border-line bg-white hover:border-navy/40'}`}>
                      <input type="radio" name="after3Choice" value={x.shortName} checked={code === x.shortName} disabled={done} onChange={() => setCode(x.shortName)} className="sr-only" />
                      <span className={`flex h-10 w-14 shrink-0 items-center justify-center rounded-[10px] text-[12px] font-bold ${done ? 'bg-white text-muted' : 'bg-navy text-white'}`}>{x.shortName}</span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={`text-sm font-semibold ${done ? 'text-muted' : ''}`}>{x.name}</span>
                        <span className="text-[12.5px] text-muted">{a.afterForm3Rows[x.shortName]}</span>
                      </span>
                      {done && <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[12px] font-semibold text-muted">{a.alreadyAdded}</span>}
                    </label>
                  );
                })}
              </fieldset>
            </div>
          )}

          {step === 'other' && (
            <div className="flex flex-col gap-4">
              {back}
              <TextField name="name" label={i.name} placeholder={i.namePlaceholder} maxLength={160} error={fieldError('name')} />
              <TextField name="shortName" label={i.shortName} placeholder={i.shortNamePlaceholder} maxLength={20} />
              <TypePicker t={t} value={type} onChange={setType} error={fieldError('type')} types={OTHER_TYPES} />
              <div className="flex flex-col gap-2">
                <Dropdown label={a.mainCampus} value={state} onChange={setState} options={MalaysianStates.map((x) => ({ value: x, label: x }))} placeholder={i.statePlaceholder} noMatchesLabel={noMatches} />
                <p className="text-[13px] text-muted">{a.mainCampusHint}</p>
              </div>
            </div>
          )}
        </form>
      </Modal>
    </>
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
