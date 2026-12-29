'use client';

import { useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import type { HigherQualification } from '@edulaunch/contracts';
import { FormAlert } from '@/components/auth/fields';
import { Modal } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { chooseEducationLevel, previewEducationLevel } from '@/lib/auth/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import type { RecordSummary } from '@/lib/profile/api';
import { EDUCATION_LEVELS, QUALIFICATION_CHOICES } from '@/lib/profile/levels';
import { recordLabel } from '@/lib/profile/records';

type Level = (typeof EDUCATION_LEVELS)[number]['level'];

interface InitialLevel {
  level: Level | null;
  formYear: number | null;
  higherQualification: HigherQualification | null;
}

const selectClass =
  'h-11 w-full rounded-[12px] border border-[#9aa3b2] bg-white px-3 text-[15px] text-navy outline-none transition-colors focus:border-navy focus:ring-2 focus:ring-navy/15';
const secondaryBtn =
  'inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:opacity-60';

/**
 * View-first Education Level editor for Academic Profile settings:
 * shows Education level and Qualification/Form separately in read-only mode, opens one inline form
 * on Edit (no qualification popup), and shows a confirmation modal only when records would be deleted.
 */
export function EducationLevelEditor({
  locale,
  title,
  description,
  initial,
  onboarding,
  errors,
  qualifications,
  history,
  savedLabel,
  labels,
}: {
  locale: Locale;
  title: string;
  description: string;
  initial: InitialLevel;
  onboarding: Dictionary['onboarding'];
  errors: Dictionary['auth']['errors'];
  qualifications: Dictionary['higher']['qualifications'];
  history: Dictionary['academic']['history'];
  savedLabel: string;
  labels: Dictionary['profile']['levelEditor'];
}) {
  const [editing, setEditing] = useState(!initial.level);
  const [saved, setSaved] = useState<InitialLevel>(initial);
  const [level, setLevel] = useState<Level | null>(initial.level);
  const [formYear, setFormYear] = useState<number | null>(initial.formYear);
  const [higher, setHigher] = useState<HigherQualification | null>(initial.higherQualification);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | undefined>();
  const [toRemove, setToRemove] = useState<RecordSummary[] | null>(null);

  const [state, dispatch, pending] = useActionState(chooseEducationLevel, {});
  const [, startTransition] = useTransition();
  const pendingChoice = useRef<InitialLevel>(saved);
  const lastSaved = useRef(state.savedAt);

  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastSaved.current) {
      lastSaved.current = state.savedAt;
      setSaved(pendingChoice.current);
      setEditing(false);
      setToRemove(null);
    }
  }, [state.savedAt]);

  const selectedDef = EDUCATION_LEVELS.find((l) => l.level === level);
  const qualificationChoices = level ? QUALIFICATION_CHOICES[level] : undefined;
  const requiresForm = Boolean(selectedDef?.forms);
  const requiresQualification = Boolean(qualificationChoices);

  const isComplete = Boolean(level) && (!requiresForm || formYear !== null) && (!requiresQualification || higher !== null);
  const hasChanged = level !== saved.level || (requiresForm ? formYear !== saved.formYear : false) || (requiresQualification ? higher !== saved.higherQualification : false);

  const buildFormData = () => {
    const fd = new FormData();
    fd.set('locale', locale);
    fd.set('stay', '1');
    fd.set('level', level ?? '');
    if (requiresForm && formYear !== null) fd.set('formYear', String(formYear));
    fd.set('higherQualification', requiresQualification ? (higher ?? '') : '');
    return fd;
  };

  const commitSave = () => {
    setToRemove(null);
    pendingChoice.current = {
      level,
      formYear: requiresForm ? formYear : null,
      higherQualification: requiresQualification ? higher : null,
    };
    const fd = buildFormData();
    startTransition(() => dispatch(fd));
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isComplete || !hasChanged || checking || pending) return;
    setCheckError(undefined);
    setChecking(true);
    try {
      const result = await previewEducationLevel(buildFormData());
      if ('error' in result) {
        setCheckError(errors[result.error]);
        return;
      }
      if (result.remove.length > 0) {
        setToRemove(result.remove);
        return;
      }
      commitSave();
    } finally {
      setChecking(false);
    }
  };

  const cancelEdit = () => {
    setLevel(saved.level);
    setFormYear(saved.formYear);
    setHigher(saved.higherQualification);
    setCheckError(undefined);
    setToRemove(null);
    setEditing(false);
  };

  const savedDef = EDUCATION_LEVELS.find((l) => l.level === saved.level);
  const levelDisplay = saved.level ? onboarding.levels[saved.level].title : null;
  const subLabel = savedDef?.forms ? labels.formLabel : labels.qualificationLabel;
  const subDisplay = savedDef?.forms && saved.formYear
    ? format(onboarding.levels[saved.level!].short, { form: saved.formYear })
    : saved.higherQualification
      ? qualifications[saved.higherQualification]
      : null;

  const alert = checkError ?? (!pending && state.error ? errors[state.error] : undefined);
  const busy = pending || checking;

  return (
    <section id="tahap" aria-labelledby="tahap-title" className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h3 id="tahap-title" className="text-[17px] font-semibold">
            {title}
          </h3>
          <p className="text-sm text-muted">{description}</p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setLevel(saved.level);
              setFormYear(saved.formYear);
              setHigher(saved.higherQualification);
              setCheckError(undefined);
              setEditing(true);
            }}
            className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-[10px] border border-line bg-white px-3.5 text-sm font-semibold text-navy transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
          >
            <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>{labels.edit}</span>
          </button>
        )}
      </div>

      {!editing ? (
        <dl className="divide-y divide-line border-t border-line pt-2">
          <div className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-4">
            <dt className="text-sm text-muted">{labels.levelLabel}</dt>
            <dd className="text-[15px] font-medium text-navy">{levelDisplay ?? <span className="font-normal text-muted">{labels.notSet}</span>}</dd>
          </div>
          {(savedDef?.forms || (saved.level && QUALIFICATION_CHOICES[saved.level]) || subDisplay) && (
            <div className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-4">
              <dt className="text-sm text-muted">{subLabel}</dt>
              <dd className="text-[15px] font-medium text-navy">{subDisplay ?? <span className="font-normal text-muted">{labels.notSet}</span>}</dd>
            </div>
          )}
        </dl>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4 border-t border-line pt-4">
          <FormAlert>{alert}</FormAlert>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{labels.levelLabel}</span>
            <select
              value={level ?? ''}
              onChange={(e) => {
                const next = (e.target.value || null) as Level | null;
                setLevel(next);
                setFormYear(null);
                setHigher(null);
                setCheckError(undefined);
              }}
              className={selectClass}
            >
              <option value="">{labels.levelPlaceholder}</option>
              {EDUCATION_LEVELS.map(({ level: value }) => (
                <option key={value} value={value}>
                  {onboarding.levels[value].title}
                </option>
              ))}
            </select>
            {level && <span className="text-[13px] text-muted">{onboarding.levels[level].body}</span>}
          </label>

          {selectedDef?.forms && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-sm font-semibold">{labels.formLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {selectedDef.forms.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={formYear === n}
                    onClick={() => setFormYear(n)}
                    className={`h-11 min-w-14 rounded-[12px] px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 ${
                      formYear === n ? 'bg-navy text-white' : 'border border-line bg-white text-navy hover:bg-bg'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {qualificationChoices && (
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{labels.qualificationLabel}</span>
              <select
                value={higher ?? ''}
                onChange={(e) => {
                  setHigher((e.target.value || null) as HigherQualification | null);
                  setCheckError(undefined);
                }}
                className={selectClass}
              >
                <option value="">{labels.qualificationPlaceholder}</option>
                {qualificationChoices.map((q) => (
                  <option key={q} value={q}>
                    {qualifications[q]}
                  </option>
                ))}
              </select>
              <span className="text-[13px] text-muted">{onboarding.dialog.qualificationHint}</span>
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button
              type="submit"
              disabled={!isComplete || !hasChanged || busy}
              aria-busy={busy || undefined}
              className="h-11 rounded-[12px] bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {labels.saveChanges}
            </button>
            <button type="button" disabled={busy} onClick={cancelEdit} className={secondaryBtn}>
              {labels.cancel}
            </button>
          </div>
        </form>
      )}

      <Notice showKey={state.savedAt}>{savedLabel}</Notice>

      <Modal
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        alert
        tone="danger"
        title={onboarding.dialog.removeTitle}
        description={onboarding.dialog.removeBody}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          </svg>
        }
        footer={
          <>
            <button type="button" data-autofocus onClick={() => setToRemove(null)} className={secondaryBtn}>
              {onboarding.dialog.cancel}
            </button>
            <button
              type="button"
              onClick={commitSave}
              className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {onboarding.dialog.confirm}
            </button>
          </>
        }
      >
        {toRemove && (
          <ul className="list-disc pl-5 text-sm text-navy">
            {toRemove.map((r) => (
              <li key={r.id}>{recordLabel(r, history)}</li>
            ))}
          </ul>
        )}
      </Modal>
    </section>
  );
}
