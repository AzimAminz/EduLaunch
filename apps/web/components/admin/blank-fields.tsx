'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { Modal } from '@/components/ui/modal';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { ButtonLink, IconText, buttonClass, focusRing } from './ui';

type Words = Dictionary['admin']['programme']['blank'];

const EVENT = 'edulaunch:blank-fields';
const keyOf = (programmeId: string) => `edulaunch.blank.${programmeId}`;
const read = (programmeId: string) => {
  try {
    return localStorage.getItem(keyOf(programmeId)) ?? '';
  } catch {
    return '';
  }
};
const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
};

/**
 * The empty fields of a programme the admin chose to ignore. Kept in this browser (it is a reminder, not programme
 * data), and shared by the edit form and the programme page.
 */
export function useIgnoredBlanks(programmeId: string) {
  const stored = useSyncExternalStore(subscribe, () => read(programmeId), () => '');
  const ignored = new Set(stored.split(',').filter(Boolean));
  const save = useCallback(
    (fields: Set<string>) => {
      try {
        if (fields.size) localStorage.setItem(keyOf(programmeId), [...fields].join(','));
        else localStorage.removeItem(keyOf(programmeId));
      } catch {
        // Without storage the reminder simply stays.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [programmeId],
  );
  return {
    ignored,
    ignore: (field: string) => save(new Set([...ignored, field])),
    restore: (fields: string[]) => save(new Set([...ignored].filter((x) => !fields.includes(x)))),
  };
}

const linkButton = `inline-flex min-h-8 items-center rounded-md px-2 text-[13px] font-semibold text-navy underline-offset-2 hover:underline ${focusRing}`;

/** "Not filled in  [Ignore]", under an empty field. */
export function BlankNote({ label, onIgnore, t }: { label: string; onIgnore?: () => void; t: Words }) {
  return (
    <div className="flex items-center gap-1.5 text-[13px] font-medium text-warn-ink">
      <AdminIcon name="alert" size={14} className="shrink-0" />
      <span>{t.label}</span>
      {onIgnore && (
        <button type="button" onClick={onIgnore} aria-label={format(t.ignoreField, { field: label })} className={`${linkButton} ml-auto`}>
          {t.ignore}
        </button>
      )}
    </div>
  );
}

/** How many empty fields are ignored, with the way to show them again. */
export function IgnoredBlanks({ programmeId, blanks, t }: { programmeId: string; blanks: string[]; t: Words }) {
  const { ignored, restore } = useIgnoredBlanks(programmeId);
  const hidden = blanks.filter((x) => ignored.has(x));
  if (hidden.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-muted">
      {format(t.ignored, { n: hidden.length })}
      <button type="button" onClick={() => restore(hidden)} className={linkButton}>
        {t.restore}
      </button>
    </p>
  );
}

/**
 * The small warning beside an empty field's label on the programme page. Pressing it explains, and offers to ignore
 * the field or to open the form at it (`fillHref`). It goes away once ignored; a required field cannot be ignored.
 */
export function BlankMark({ programmeId, field, label, required, fillHref, t }: { programmeId: string; field: string; label: string; required?: boolean; fillHref: string | null; t: Words }) {
  const { ignored, ignore } = useIgnoredBlanks(programmeId);
  const [open, setOpen] = useState(false);
  if (!required && ignored.has(field)) return null;
  return (
    <>
      {/* The margins keep the row as high as a label without a mark; the pressable area is larger than the icon. */}
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={format(t.about, { field: label })} className={`relative -my-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-warn-soft text-warn-ink transition-colors duration-150 after:absolute after:-inset-2.5 hover:bg-yellow ${focusRing}`}>
        <AdminIcon name="alert" size={12} />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        tone="warn"
        icon={<AdminIcon name="alert" size={20} className="text-warn-ink" />}
        title={format(t.title, { field: label })}
        description={required ? t.bodyRequired : t.body}
        footer={
          <>
            {/* Leaving stands apart on the left; the two answers are together on the right, the usual one filled. */}
            <button type="button" onClick={() => setOpen(false)} className={`${buttonClass('ghost')} mr-auto`}>
              {t.cancel}
            </button>
            {!required && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  ignore(field);
                }}
                className={buttonClass('secondary')}
              >
                <IconText>{t.ignore}</IconText>
              </button>
            )}
            {fillHref && (
              <ButtonLink href={fillHref} icon="pencil" primary>
                {t.fill}
              </ButtonLink>
            )}
          </>
        }
      />
    </>
  );
}
