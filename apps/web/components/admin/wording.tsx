'use client';

import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import { Modal } from '@/components/ui/modal';
import type { ProgrammeText, TranslationDecision } from '@/lib/admin/api';
import { decideText } from '@/lib/admin/programme-text-actions';
import { isOfficial, wordingIn } from '@/lib/admin/wording';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { Chip, IconText, buttonClass, fieldClass, focusRing } from './ui';

type T = Dictionary['admin']['programme']['languages'];
const CODE = { ms: 'BM', en: 'EN' } as const;
const segment = (current: boolean) => `inline-flex h-9 min-w-14 items-center justify-center rounded-[7px] px-3.5 text-sm font-semibold transition-colors duration-150 ${focusRing} ${current ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`;

/**
 * How many texts on the page still wait for a translation. The page is read in the language chosen in the sidebar
 * (BM | EN there), so an admin checks the other language by switching it.
 */
export function TranslationsWaiting({ waiting, t }: { waiting: number; t: T }) {
  if (waiting === 0) return null;
  return (
    <p className="flex items-center gap-1.5 text-[13px] text-warn-ink">
      <AdminIcon name="alert" size={15} className="shrink-0" />
      {format(t.waiting, { n: waiting })}
    </p>
  );
}

/**
 * One official text in the chosen language, where it stands on the page. A translation is corrected by pressing the
 * pencil beside it; the official text is changed on the edit page only.
 */
export function Wording({ locale, source, text, shown, chip = false, t }: { locale: Locale; source: string; text: ProgrammeText | undefined; shown: Locale; chip?: boolean; t: T }) {
  const [open, setOpen] = useState(false);
  const editable = !!text?.id && !isOfficial(text, shown);
  const words = wordingIn(text, source, shown);
  const waits = editable && text.waiting;
  const look = chip ? `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] ${waits ? 'bg-warn-soft text-warn-ink' : 'bg-idle-soft text-idle-ink'}` : '';
  if (!editable) return chip ? <span className={look}>{words}</span> : words;
  const label = `${waits ? t.write : t.edit}: ${source}`;
  return (
    <>
      {chip ? (
        <button type="button" aria-label={label} onClick={() => setOpen(true)} className={`${look} text-left hover:ring-1 hover:ring-navy/25 ${focusRing}`}>
          {words}
          <AdminIcon name="pencil" size={12} className="shrink-0 opacity-60" />
        </button>
      ) : (
        <>
          <span lang={waits ? text.sourceLanguage : shown}>{words}</span>{' '}
          <button type="button" aria-label={label} onClick={() => setOpen(true)} className={`inline-flex min-h-7 items-center gap-1 rounded-[7px] px-1.5 align-middle text-[12px] font-semibold ${waits ? 'bg-warn-soft text-warn-ink' : 'text-muted hover:bg-navy/[0.06] hover:text-navy'} ${focusRing}`}>
            <AdminIcon name="pencil" size={13} />
            {waits && t.missing}
          </button>
        </>
      )}
      <CorrectionModal locale={locale} text={text} shown={shown} open={open} onClose={() => setOpen(false)} t={t} />
    </>
  );
}

/** Corrects one translation, beside its official text. Says how many programmes it changes. */
function CorrectionModal({ locale, text, shown, open, onClose, t }: { locale: Locale; text: ProgrammeText; shown: Locale; open: boolean; onClose: () => void; t: T }) {
  const { id, source, sourceLanguage, translated, status, method, usedBy } = text;
  const translation = status === 'approved' ? translated : null;
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const value = draft ?? translated ?? '';
  const close = () => {
    setDraft(null);
    onClose();
  };
  const run = (decision: TranslationDecision, done: string) =>
    start(async () => {
      const r = await decideText(locale, id!, decision);
      toast(r.ok ? done : t.error, r.ok ? 'ok' : 'bad');
      if (r.ok) close();
    });
  const reason = translation ? null : status === 'missing' || status === 'pending' ? t.state.queued : method === 'ai' && text.waiting ? t.state.refused : t.state.kept;

  return (
    <Modal
      open={open}
      onClose={close}
      busy={busy}
      icon={<AdminIcon name="languages" size={20} />}
      title={format(t.field, { language: CODE[shown] })}
      description={reason}
      footer={
        <>
          <button type="button" disabled={busy} onClick={close} className={buttonClass('secondary')}>
            {t.cancel}
          </button>
          <button type="button" disabled={busy || value.trim().length < 2 || value.trim() === translation} onClick={() => run({ action: 'edit', translated: value }, t.done.save)} className={buttonClass('primary')}>
            <IconText icon="check" busy={busy}>
              {t.save}
            </IconText>
          </button>
        </>
      }
    >
      <div className="flex min-w-0 flex-col gap-3">
        <div className="max-h-48 overflow-y-auto rounded-[10px] bg-bg px-3.5 py-2.5 text-sm">
          <p className="text-[12px] font-semibold text-muted">{format(t.officialIn, { language: CODE[sourceLanguage] })}</p>
          <p lang={sourceLanguage} className="whitespace-pre-line break-words">
            {source}
          </p>
        </div>
        <textarea data-autofocus aria-label={format(t.field, { language: CODE[shown] })} lang={shown} rows={source.length > 160 ? 7 : 3} maxLength={3000} disabled={busy} value={value} onChange={(e) => setDraft(e.target.value)} className={fieldClass} />
        {usedBy > 1 && (
          <p className="flex items-start gap-1.5 text-[13px] text-warn-ink">
            <AdminIcon name="info" size={15} className="mt-0.5 shrink-0" />
            {format(t.shared, { n: usedBy })}
          </p>
        )}
        <div className="-ml-2 flex flex-wrap gap-1">
          {status !== 'missing' && method !== 'rules' && (
            <button type="button" disabled={busy} onClick={() => run({ action: 'reset' }, t.done.again)} className={buttonClass('ghost', 'sm')}>
              {t.again}
            </button>
          )}
          {(translation || text.waiting) && (
            <button type="button" disabled={busy} onClick={() => run({ action: 'reject' }, t.done.keep)} className={buttonClass('ghost', 'sm')}>
              {t.keep}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/**
 * An edit page in two languages: the form holds the official text, and the other language lists its translations to
 * correct. The form stays mounted while hidden, so nothing typed is lost when switching.
 */
export function EditInTwoLanguages({ locale, texts, t, children, inside = false }: { locale: Locale; texts: ProgrammeText[]; t: T; children: ReactNode; inside?: boolean }) {
  // Nearly every source is in BM; a programme written in English is edited in English.
  const official: Locale = texts.filter((x) => x.sourceLanguage === 'en').length * 2 > texts.length ? 'en' : 'ms';
  const [shown, setShown] = useState<Locale>(official);
  const ordered = [...texts].sort((a, b) => Number(b.waiting) - Number(a.waiting));
  const waiting = texts.filter((x) => x.waiting).length;
  const toggle = (
    <div role="group" aria-label={t.label} className="inline-flex rounded-[10px] border border-line bg-white p-1">
      {(['ms', 'en'] as const).map((l) => (
        <button key={l} type="button" aria-pressed={shown === l} onClick={() => setShown(l)} className={`${segment(shown === l)} gap-1.5`}>
          {CODE[l]}
          {l !== official && waiting > 0 && <span className="min-w-5 rounded-full bg-yellow px-1.5 text-center text-[12px] leading-5 tabular-nums text-navy">{waiting}</span>}
        </button>
      ))}
    </div>
  );
  const note = <p className="text-[13px] text-muted">{shown === official ? t.editOfficial : t.editTranslation}</p>;
  const list = (
    <ul className="overflow-hidden rounded-[14px] border border-line bg-white">
      {ordered.length === 0 && <li className="px-4 py-4 text-sm text-muted">{t.nothingSaved}</li>}
      {ordered.map((x) => (
        <li key={x.source} className={`flex flex-col gap-0.5 border-t border-line px-4 py-3 first:border-t-0 sm:px-5 ${x.waiting && !isOfficial(x, shown) ? 'bg-warn-soft/40' : ''}`}>
          <span className="text-[12px] text-muted">{t.parts[x.part]}</span>
          <div className="whitespace-pre-line break-words text-sm font-medium">
            <Wording locale={locale} source={x.source} text={x} shown={shown} t={t} />
          </div>
          {isOfficial(x, shown) ? (
            <span>
              <Chip>{t.official}</Chip>
            </span>
          ) : (
            wordingIn(x, x.source, shown) !== x.source && (
              <p lang={x.sourceLanguage} className="whitespace-pre-line break-words text-[13px] text-muted">
                {x.source}
              </p>
            )
          )}
        </li>
      ))}
    </ul>
  );
  // Inside: the form places the switch and the list itself (see useTwoLanguages).
  if (inside) return <TwoLanguages.Provider value={{ toggle, note, list, translating: shown !== official }}>{children}</TwoLanguages.Provider>;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {toggle}
        {note}
      </div>
      <div hidden={shown !== official}>{children}</div>
      {shown !== official && list}
    </div>
  );
}

const TwoLanguages = createContext<{ toggle: ReactNode; note: ReactNode; list: ReactNode; translating: boolean } | null>(null);

/** The BM | EN switch, its note and the translation list, for a form inside `EditInTwoLanguages inside`; else null. */
export const useTwoLanguages = () => useContext(TwoLanguages);
