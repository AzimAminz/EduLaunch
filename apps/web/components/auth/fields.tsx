'use client';

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/ui/icon';
import { InfoTip } from '@/components/ui/info-tip';

const INPUT = 'w-full rounded-[10px] border bg-white px-4 py-3.5 text-[15px] text-navy placeholder:text-muted/80 outline-none focus:border-navy focus:ring-2 focus:ring-navy/15';

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  /** A short note behind an "i" beside the label, for what most people do not need to read. */
  info?: string;
  /** Must be filled in: a red "*" after the label. */
  mark?: boolean;
  trailing?: ReactNode;
}

/** A labelled input. Errors are announced and linked to the input, so screen readers read them too. */
export function TextField({ label, error, hint, info, mark, trailing, ...input }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
          {mark && <span aria-hidden className="ml-0.5 text-red">*</span>}
        </label>
        {info && <InfoTip text={info} />}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-required={mark || undefined}
          aria-describedby={error || hint ? noteId : undefined}
          className={`${INPUT} ${error ? 'border-red' : 'border-[#9aa3b2]'} ${trailing ? 'pr-24' : ''}`}
          {...input}
        />
        {trailing && <div className="absolute inset-y-0 right-3 flex items-center">{trailing}</div>}
      </div>
      {(error || hint) && (
        <p id={noteId} className={`text-[13px] leading-tight ${error ? 'text-red' : 'text-muted'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/** A labelled choice from a list; the first, empty option means "not set". */
export function SelectField({ label, hint, empty, options, ...select }: { name: string; label: string; hint?: string; empty: string; options: readonly string[]; defaultValue?: string; autoComplete?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <select id={id} aria-describedby={hint ? `${id}-note` : undefined} className={`${INPUT} border-[#9aa3b2]`} {...select}>
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      {hint && (
        <p id={`${id}-note`} className="text-[13px] leading-tight text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Password input with a "Show" / "Hide" switch, as in the Figma screens. */
export function PasswordField({ showLabel, hideLabel, ...props }: FieldProps & { showLabel: string; hideLabel: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} className="rounded-md px-2 py-1 text-[13px] font-semibold text-[#2f5bd3] hover:bg-blue">
          {visible ? hideLabel : showLabel}
        </button>
      }
    />
  );
}

/**
 * Main navy button. Shows that the form is being sent and cannot be pressed twice.
 * `pending` is passed by forms that submit through `useFormAction` (React's form status does not see those). */
export function SubmitButton({ children, icon, pending: busy }: { children: ReactNode; icon?: string; pending?: boolean }) {
  const status = useFormStatus();
  const pending = busy ?? status.pending;
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-navy px-5 py-3.5 text-base font-semibold text-white hover:bg-navy/90 disabled:cursor-wait disabled:opacity-70"
    >
      {icon && <Icon src={icon} size={20} />}
      {children}
    </button>
  );
}

export function FormAlert({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="animate-alert-in rounded-[10px] border border-red/40 bg-red/10 px-4 py-3 text-sm font-medium text-navy">
      {children}
    </p>
  );
}
