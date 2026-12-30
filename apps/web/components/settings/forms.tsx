'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MalaysianStates } from '@edulaunch/contracts';
import { FormAlert, PasswordField, SelectField, TextField } from '@/components/auth/fields';
import { Modal } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useFormAction } from '@/components/ui/use-form-action';
import type { Dictionary } from '@/lib/i18n/locale';
import { changeEmail, changePassword, confirmParentConsent, deleteAccount, saveNotifications, saveProfile, signOutOtherDevices, type SettingsState } from '@/lib/settings/actions';

type Errors = Dictionary['auth']['errors'];
type T = Dictionary['settings'];

const saveBtn = 'h-11 rounded-[12px] bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:opacity-60';
const cancelBtn = 'h-11 rounded-[12px] border border-line bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:opacity-60';
const editTriggerBtn = 'inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-[10px] border border-line bg-white px-3.5 text-sm font-semibold text-navy transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40';

const PencilIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const MailIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

const LockIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const err = (state: SettingsState, errors: Errors, field: string) => {
  const key = state.fieldErrors?.[field];
  return key ? errors[key] : undefined;
};

/** View-first settings panel: shows read-only values by default and reveals the form only when clicked. */
function EditableCard({
  title,
  description,
  actionLabel,
  actionIcon,
  editing,
  dirty,
  onStartEdit,
  viewContent,
  editContent,
  notice,
}: {
  title: string;
  description?: string;
  actionLabel: string;
  actionIcon: ReactNode;
  editing: boolean;
  dirty: boolean;
  onStartEdit: () => void;
  viewContent: ReactNode;
  editContent: ReactNode;
  notice?: ReactNode;
}) {
  // Warn before refreshing or closing the tab if this section has unsaved edits.
  useEffect(() => {
    if (!editing || !dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editing, dirty]);

  return (
    <section className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h3 className="text-[17px] font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {!editing && (
          <button type="button" onClick={onStartEdit} className={editTriggerBtn}>
            {actionIcon}
            <span>{actionLabel}</span>
          </button>
        )}
      </div>

      {editing ? editContent : viewContent}
      {notice}
    </section>
  );
}

/** Action buttons shared across Edit Mode forms. */
function EditFooter({ pending, saveLabel, cancelLabel, onCancel }: { pending: boolean; saveLabel: string; cancelLabel: string; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <button type="submit" disabled={pending} aria-busy={pending || undefined} className={saveBtn}>
        {saveLabel}
      </button>
      <button type="button" disabled={pending} onClick={onCancel} className={cancelBtn}>
        {cancelLabel}
      </button>
    </div>
  );
}

function ReadRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-[15px] font-medium text-navy">{value}</dd>
    </div>
  );
}

export function ProfileForm({ locale, values, t, errors }: { locale: string; values: { fullName: string; schoolName: string; state: string; dateOfBirth: string }; t: T; errors: Errors }) {
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [shown, setShown] = useState(values);
  const [state, onSubmit, pending] = useFormAction<SettingsState>(saveProfile, {});
  const pendingValues = useRef(shown);
  const lastSaved = useRef(state.savedAt);

  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastSaved.current) {
      lastSaved.current = state.savedAt;
      setShown(pendingValues.current);
      setEditing(false);
      setDirty(false);
    }
  }, [state.savedAt]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const fd = new FormData(e.currentTarget);
    pendingValues.current = {
      fullName: String(fd.get('fullName') ?? '').trim(),
      schoolName: String(fd.get('schoolName') ?? '').trim(),
      state: String(fd.get('state') ?? ''),
      dateOfBirth: String(fd.get('dateOfBirth') ?? '').trim(),
    };
    onSubmit(e);
  };

  const requestCancel = () => {
    if (dirty) setConfirmDiscard(true);
    else {
      setEditing(false);
      setDirty(false);
    }
  };

  return (
    <>
      <EditableCard
        title={t.profile.title}
        description={t.profile.hint}
        actionLabel={t.view.editProfile}
        actionIcon={<PencilIcon />}
        editing={editing}
        dirty={dirty}
        onStartEdit={() => {
          setEditing(true);
          setDirty(false);
        }}
        notice={<Notice showKey={state.savedAt}>{t.saved}</Notice>}
        viewContent={
          <dl className="divide-y divide-line border-t border-line pt-2">
            <ReadRow label={t.profile.fullName} value={shown.fullName || <span className="font-normal text-muted">{t.view.notSet}</span>} />
            <ReadRow label={t.profile.school} value={shown.schoolName || <span className="font-normal text-muted">{t.view.notSet}</span>} />
            <ReadRow label={t.profile.state} value={shown.state || <span className="font-normal text-muted">{t.view.notSet}</span>} />
            <ReadRow label={t.profile.dateOfBirth} value={shown.dateOfBirth || <span className="font-normal text-muted">{t.view.notSet}</span>} />
          </dl>
        }
        editContent={
          <form onSubmit={handleSubmit} onInput={() => setDirty(true)} onChange={() => setDirty(true)} className="flex flex-col gap-4 border-t border-line pt-4">
            <input type="hidden" name="locale" value={locale} />
            <FormAlert>{!pending && state.error ? errors[state.error] : undefined}</FormAlert>
            <TextField name="fullName" label={t.profile.fullName} defaultValue={shown.fullName} maxLength={120} autoComplete="name" required error={err(state, errors, 'fullName')} />
            <TextField name="schoolName" label={t.profile.school} hint={t.profile.schoolHint} defaultValue={shown.schoolName} maxLength={160} autoComplete="organization" error={err(state, errors, 'schoolName')} />
            <SelectField name="state" label={t.profile.state} hint={t.profile.stateHint} empty={t.profile.stateEmpty} options={MalaysianStates} defaultValue={shown.state} autoComplete="address-level1" />
            <TextField name="dateOfBirth" type="date" label={t.profile.dateOfBirth} hint={t.profile.dateOfBirthHint} defaultValue={shown.dateOfBirth} autoComplete="bday" error={err(state, errors, 'dateOfBirth')} />
            <EditFooter pending={pending} saveLabel={t.view.saveChanges} cancelLabel={t.view.cancel} onCancel={requestCancel} />
          </form>
        }
      />
      <DiscardModal open={confirmDiscard} t={t.view} onKeep={() => setConfirmDiscard(false)} onDiscard={() => { setConfirmDiscard(false); setEditing(false); setDirty(false); }} />
    </>
  );
}

export function EmailForm({ locale, email, t, errors }: { locale: string; email: string; t: T; errors: Errors }) {
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [state, onSubmit, pending] = useFormAction<SettingsState>(changeEmail, {});
  const lastSaved = useRef(state.savedAt);

  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastSaved.current && state.notice === 'emailSent') {
      lastSaved.current = state.savedAt;
      setEditing(false);
      setDirty(false);
    }
  }, [state.savedAt, state.notice]);

  const requestCancel = () => {
    if (dirty) setConfirmDiscard(true);
    else {
      setEditing(false);
      setDirty(false);
    }
  };

  return (
    <>
      <EditableCard
        title={t.security.emailTitle}
        description={t.security.emailHint}
        actionLabel={t.view.changeEmail}
        actionIcon={<MailIcon />}
        editing={editing}
        dirty={dirty}
        onStartEdit={() => {
          setEditing(true);
          setDirty(false);
        }}
        notice={
          !pending && state.notice === 'emailSent' ? (
            <p role="status" className="rounded-[12px] bg-mint px-4 py-3 text-sm text-[#1f6b47]">
              {t.security.emailSent}
            </p>
          ) : undefined
        }
        viewContent={
          <dl className="border-t border-line pt-2">
            <ReadRow label={t.security.currentEmail.replace(/:$/, '')} value={email} />
          </dl>
        }
        editContent={
          <form onSubmit={onSubmit} onInput={() => setDirty(true)} className="flex flex-col gap-4 border-t border-line pt-4">
            <input type="hidden" name="locale" value={locale} />
            <p className="text-sm text-muted">
              {t.security.currentEmail} <span className="font-semibold text-navy">{email}</span>
            </p>
            <FormAlert>{!pending && state.error ? errors[state.error] : undefined}</FormAlert>
            <TextField name="email" type="email" label={t.security.newEmail} autoComplete="email" required error={err(state, errors, 'email')} />
            <EditFooter pending={pending} saveLabel={t.security.changeEmail} cancelLabel={t.view.cancel} onCancel={requestCancel} />
          </form>
        }
      />
      <DiscardModal open={confirmDiscard} t={t.view} onKeep={() => setConfirmDiscard(false)} onDiscard={() => { setConfirmDiscard(false); setEditing(false); setDirty(false); }} />
    </>
  );
}

export function PasswordForm({ locale, t, errors }: { locale: string; t: T; errors: Errors }) {
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [state, onSubmit, pending] = useFormAction<SettingsState>(changePassword, {});
  const show = { showLabel: t.security.show, hideLabel: t.security.hide };
  const lastSaved = useRef(state.savedAt);

  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastSaved.current) {
      lastSaved.current = state.savedAt;
      setEditing(false);
      setDirty(false);
    }
  }, [state.savedAt]);

  const requestCancel = () => {
    if (dirty) setConfirmDiscard(true);
    else {
      setEditing(false);
      setDirty(false);
    }
  };

  return (
    <>
      <EditableCard
        title={t.security.passwordTitle}
        description={t.security.passwordTitleHint}
        actionLabel={t.view.changePassword}
        actionIcon={<LockIcon />}
        editing={editing}
        dirty={dirty}
        onStartEdit={() => {
          setEditing(true);
          setDirty(false);
        }}
        notice={<Notice showKey={state.savedAt}>{t.security.passwordChanged}</Notice>}
        viewContent={
          <dl className="border-t border-line pt-2">
            <ReadRow label={t.security.passwordTitle} value={<span className="tracking-widest">••••••••</span>} />
          </dl>
        }
        editContent={
          <form key={state.savedAt ?? 0} onSubmit={onSubmit} onInput={() => setDirty(true)} className="flex flex-col gap-4 border-t border-line pt-4">
            <input type="hidden" name="locale" value={locale} />
            <FormAlert>{!pending && state.error ? errors[state.error] : undefined}</FormAlert>
            <PasswordField name="currentPassword" label={t.security.currentPassword} autoComplete="current-password" required error={err(state, errors, 'currentPassword')} {...show} />
            <PasswordField name="newPassword" label={t.security.newPassword} hint={t.security.passwordHint} autoComplete="new-password" required error={err(state, errors, 'newPassword')} {...show} />
            <PasswordField name="confirmPassword" label={t.security.confirmPassword} autoComplete="new-password" required error={err(state, errors, 'confirmPassword')} {...show} />
            <EditFooter pending={pending} saveLabel={t.security.changePassword} cancelLabel={t.view.cancel} onCancel={requestCancel} />
          </form>
        }
      />
      <DiscardModal open={confirmDiscard} t={t.view} onKeep={() => setConfirmDiscard(false)} onDiscard={() => { setConfirmDiscard(false); setEditing(false); setDirty(false); }} />
    </>
  );
}

export function NotificationsForm({ locale, prefs, t, errors }: { locale: string; prefs: { requirementChanges: boolean; resultReleases: boolean }; t: T; errors: Errors }) {
  const [state, onSubmit, pending] = useFormAction<SettingsState>(saveNotifications, {});
  const [values, setValues] = useState(prefs);
  const form = useRef<HTMLFormElement>(null);
  const toggles = [
    { name: 'requirementChanges' as const, on: values.requirementChanges, title: t.notifications.requirementChanges, hint: t.notifications.requirementChangesHint },
    { name: 'resultReleases' as const, on: values.resultReleases, title: t.notifications.resultReleases, hint: t.notifications.resultReleasesHint },
  ];

  return (
    <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {toggles.map((x) => (
        <label key={x.name} className="flex cursor-pointer items-center justify-between gap-4 border-b border-line pb-4 last:border-0 last:pb-0">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold text-navy">{x.title}</span>
            <span className="text-sm text-muted">{x.hint}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2.5">
            <span className={`text-xs font-semibold ${x.on ? 'text-[#145c3b]' : 'text-muted'}`} aria-hidden>
              {x.on ? t.view.on : t.view.off}
            </span>
            <input
              type="checkbox"
              role="switch"
              name={x.name}
              checked={x.on}
              aria-checked={x.on}
              aria-busy={pending || undefined}
              disabled={pending}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, [x.name]: e.target.checked }));
                form.current?.requestSubmit();
              }}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative h-6 w-11 shrink-0 rounded-full bg-[#c3c9d4] transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#1f6b47] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-navy/40 peer-disabled:opacity-60 motion-reduce:after:transition-none"
            />
          </span>
        </label>
      ))}
      <div className="min-h-5">
        <Notice showKey={state.savedAt}>{t.saved}</Notice>
        {!pending && state.error && <p role="alert" className="text-[13px] text-[#b33a35]">{errors[state.error]}</p>}
      </div>
    </form>
  );
}

function DiscardModal({ open, t, onKeep, onDiscard }: { open: boolean; t: T['view']; onKeep: () => void; onDiscard: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onKeep}
      alert
      tone="warn"
      title={t.discardTitle}
      description={t.discardBody}
      icon={
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 9v4M12 17h.01" />
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
        </svg>
      }
      footer={
        <>
          <button type="button" data-autofocus onClick={onKeep} className={cancelBtn}>
            {t.keepEditing}
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
          >
            {t.discard}
          </button>
        </>
      }
    />
  );
}

export function SignOutOthers({ t, errors }: { t: T; errors: Errors }) {
  const [confirming, setConfirming] = useState(false);
  const [state, onSubmit, pending] = useFormAction<SettingsState>(signOutOtherDevices, {});
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => setConfirming(true)}
        className="h-11 rounded-[12px] border border-line bg-white px-5 text-sm font-semibold transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:opacity-60"
      >
        {t.security.signOutOthers}
      </button>
      <Notice showKey={state.notice === 'signedOutOthers' ? state.savedAt : undefined}>{t.security.signedOutOthers}</Notice>
      {!pending && state.error && <p role="alert" className="text-[13px] text-[#b33a35]">{errors[state.error]}</p>}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        alert
        tone="danger"
        title={t.security.signOutOthersConfirm.title}
        description={t.security.signOutOthersConfirm.body}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        }
        footer={
          <>
            <button type="button" data-autofocus onClick={() => setConfirming(false)} className={cancelBtn}>
              {t.security.signOutOthersConfirm.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                formRef.current?.requestSubmit();
              }}
              className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {t.security.signOutOthersConfirm.confirm}
            </button>
          </>
        }
      />
    </form>
  );
}

export function ParentConsentForm({ locale, t, errors }: { locale: string; t: T; errors: Errors }) {
  const [state, onSubmit, pending] = useFormAction<SettingsState>(confirmParentConsent, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="agree" className="mt-0.5 size-4 shrink-0 accent-[#1b2a4a]" />
        <span>{t.privacy.consentStatement}</span>
      </label>
      {err(state, errors, 'agree') && <p role="alert" className="text-[13px] text-[#b33a35]">{t.privacy.consentRequired}</p>}
      <div>
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={saveBtn}>
          {t.privacy.consentConfirm}
        </button>
      </div>
    </form>
  );
}

export function DeleteAccountForm({ locale, t, errors }: { locale: string; t: T; errors: Errors }) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'password'>('idle');
  const [state, onSubmit, pending] = useFormAction<SettingsState>(deleteAccount, {});
  const formRef = useRef<HTMLFormElement>(null);
  const close = () => {
    if (!pending) setStep('idle');
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => setStep('confirm')}
        className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
      >
        {t.privacy.deleteButton}
      </button>

      {/* Step 1: confirm intent and show what will be deleted. */}
      <Modal
        open={step === 'confirm'}
        onClose={close}
        alert
        tone="danger"
        title={t.privacy.deleteConfirmTitle}
        description={t.privacy.deleteHint}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          </svg>
        }
        footer={
          <>
            <button type="button" data-autofocus onClick={close} className={cancelBtn}>
              {t.privacy.deleteCancel}
            </button>
            <button
              type="button"
              onClick={() => setStep('password')}
              className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {t.privacy.deleteConfirmYes}
            </button>
          </>
        }
      >
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-navy">
          {t.privacy.deleteWhat.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Modal>

      {/* Step 2: verify current password and confirmation word before permanent deletion. */}
      <Modal
        open={step === 'password'}
        onClose={close}
        alert
        busy={pending}
        tone="danger"
        title={t.privacy.deletePasswordTitle}
        description={t.privacy.deletePasswordBody}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        }
        footer={
          <>
            <button type="button" disabled={pending} onClick={close} className={cancelBtn}>
              {t.privacy.deleteCancel}
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending || undefined}
              onClick={() => formRef.current?.requestSubmit()}
              className="h-11 rounded-[12px] bg-[#b33a35] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50 disabled:opacity-60"
            >
              {t.privacy.deleteButton}
            </button>
          </>
        }
      >
        <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <FormAlert>{!pending && state.error ? errors[state.error] : undefined}</FormAlert>
          <PasswordField name="password" label={t.security.currentPassword} autoComplete="current-password" required error={err(state, errors, 'password')} showLabel={t.security.show} hideLabel={t.security.hide} />
        </form>
      </Modal>
    </div>
  );
}
