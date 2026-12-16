'use client';

import { useState, useTransition } from 'react';
import type { ProgrammeText, TranslationDecision } from '@/lib/admin/api';
import { decideText } from '@/lib/admin/programme-text-actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { Callout, Chip, IconText, buttonClass, fieldClass, focusRing } from './ui';

type T = Dictionary['admin']['programme']['languages'];
const CODE = { ms: 'BM', en: 'EN' } as const;

/**
 * The programme's official texts as a BM reader and an English reader see them. Texts with no translation yet come
 * first; a wording that reads oddly is corrected on the spot. Official text is never changed here.
 */
export function ProgrammeTranslations({ locale, programmeId, texts, routes, t }: { locale: Locale; programmeId: string; texts: ProgrammeText[]; routes: Record<string, string>; t: T }) {
  // Opens on the language that was translated, which is the one to check.
  const [shown, setShown] = useState<Locale>(() => (texts.filter((x) => x.sourceLanguage === 'ms').length * 2 >= texts.length ? 'en' : 'ms'));
  const [editing, setEditing] = useState<string | null>(null);
  const waiting = texts.filter((x) => x.waiting);
  const rest = texts.filter((x) => !x.waiting);
  const sentences = rest.filter((x) => x.part === 'sentence');
  const groups = [
    { key: 'waiting', title: t.groups.waiting, items: waiting },
    { key: 'name', title: t.groups.name, items: rest.filter((x) => x.part === 'name') },
    ...[...new Set(sentences.map((x) => x.route))].map((route) => ({ key: `route-${route}`, title: format(t.groups.route, { route: routes[route ?? ''] ?? route ?? '' }), items: sentences.filter((x) => x.route === route) })),
    // "SPM" is "SPM" in both languages: nothing to check.
    { key: 'heading', title: t.groups.heading, items: rest.filter((x) => x.part === 'heading' && x.translated !== x.source) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label={t.label} className="inline-flex rounded-[10px] border border-line bg-white p-1">
          {(['ms', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={shown === l}
              onClick={() => setShown(l)}
              className={`h-9 min-w-16 rounded-[7px] px-4 text-sm font-semibold transition-colors duration-150 ${focusRing} ${shown === l ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`}
            >
              {CODE[l]}
            </button>
          ))}
        </div>
        <p className="text-[13px] text-muted">{texts.every((x) => x.sourceLanguage === shown) ? t.allOfficial : t.intro[shown]}</p>
      </div>

      {waiting.length > 0 && (
        <Callout tone="warn" role="status">
          {format(t.waiting, { n: waiting.length })}
        </Callout>
      )}

      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`texts-${g.key}`} className="overflow-hidden rounded-[14px] border border-line bg-white">
          <h2 id={`texts-${g.key}`} className="border-b border-line px-4 py-3 text-sm font-semibold sm:px-5">
            {g.title}
          </h2>
          <ul>
            {g.items.map((x) => (
              <TextRow key={x.source} locale={locale} programmeId={programmeId} text={x} shown={shown} open={editing === x.source} onOpen={() => setEditing(x.source)} onClose={() => setEditing(null)} t={t} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** One text in the chosen language. A translation shows its official text below it, to compare. */
function TextRow({ locale, programmeId, text, shown, open, onOpen, onClose, t }: {
  locale: Locale;
  programmeId: string;
  text: ProgrammeText;
  shown: Locale;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  t: T;
}) {
  const { id, source, sourceLanguage, translated, status, method, usedBy } = text;
  const [draft, setDraft] = useState('');
  const [busy, start] = useTransition();
  const official = shown === sourceLanguage;
  const translation = status === 'approved' ? translated : null;
  const run = (decision: TranslationDecision, done: string) =>
    start(async () => {
      if (!id) return;
      const r = await decideText(locale, programmeId, id, decision);
      toast(r.ok ? done : t.error, r.ok ? 'ok' : 'bad');
      if (r.ok) onClose();
    });

  return (
    <li className={`border-t border-line px-4 py-3 first:border-t-0 sm:px-5 ${text.waiting && !official ? 'bg-warn-soft/40' : ''}`}>
      {official || !open ? (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p lang={official || !translation ? sourceLanguage : shown} className="break-words text-sm font-medium">
              {official ? source : (translation ?? source)}
            </p>
            {!official && translation && translation !== source && (
              <p lang={sourceLanguage} className="mt-0.5 break-words text-[13px] text-muted">
                {source}
              </p>
            )}
            {!official && !translation && <p className="mt-0.5 text-[13px] text-muted">{status === 'missing' || status === 'pending' ? t.state.queued : method === 'ai' && text.waiting ? t.state.refused : t.state.kept}</p>}
            {!official && translation && method === 'admin' && <p className="mt-0.5 text-[12px] font-semibold text-ok-ink">{t.corrected}</p>}
          </div>
          {official ? (
            <Chip>{t.official}</Chip>
          ) : (
            id && (
                <button
                  type="button"
                  aria-label={`${translation ? t.edit : t.write}: ${source}`}
                  onClick={() => {
                    setDraft(translated ?? '');
                    onOpen();
                  }}
                  className={buttonClass(translation ? 'ghost' : 'secondary', 'sm')}
                >
                  <IconText icon="pencil">{translation ? t.edit : t.write}</IconText>
                </button>
            )
          )}
        </div>
      ) : (
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-2.5">
          <p lang={sourceLanguage} className="break-words text-[13px] text-muted">
            <span className="font-semibold">{CODE[sourceLanguage]}:</span> {source}
          </p>
          <textarea autoFocus aria-label={format(t.field, { language: CODE[shown] })} lang={shown} rows={3} maxLength={3000} value={draft} onChange={(e) => setDraft(e.target.value)} className={fieldClass} />
          {usedBy > 1 && (
            <p className="flex items-start gap-1.5 text-[13px] text-warn-ink">
              <AdminIcon name="info" size={15} className="mt-0.5 shrink-0" />
              {format(t.shared, { n: usedBy })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {status !== 'missing' && method !== 'rules' && (
              <button type="button" onClick={() => run({ action: 'reset' }, t.done.again)} className={buttonClass('ghost', 'sm')}>
                {t.again}
              </button>
            )}
            {(translation || text.waiting) && (
              <button type="button" onClick={() => run({ action: 'reject' }, t.done.keep)} className={buttonClass('ghost', 'sm')}>
                {t.keep}
              </button>
            )}
            <span className="ml-auto flex gap-2">
              <button type="button" onClick={onClose} className={buttonClass('secondary', 'sm')}>
                {t.cancel}
              </button>
              <button type="button" disabled={busy || draft.trim().length < 2 || draft.trim() === translation} onClick={() => run({ action: 'edit', translated: draft }, t.done.save)} className={buttonClass('primary', 'sm')}>
                <IconText icon="check" busy={busy}>
                  {t.save}
                </IconText>
              </button>
            </span>
          </div>
        </fieldset>
      )}
    </li>
  );
}
