'use client';

import { useState, useTransition } from 'react';
import { prepareDrafts, saveCareers } from '@/lib/admin/career-draft-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { Chip, IconText, buttonClass, focusRing } from './ui';

type T = Dictionary['admin']['careerDrafts'];

/** Proposals shown before "more": the closest ones. */
const FIRST = 6;

/** Runs the weekly search now. */
export function CheckNow({ locale, t }: { locale: string; t: T }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await prepareDrafts(locale);
          if (!r.ok) toast(t.errors[r.error], 'bad');
          else toast(r.proposed ? format(t.found, { fields: r.fields }) : t.foundNone);
        })
      }
      className={buttonClass('secondary', 'sm')}
    >
      <IconText icon="rotate" busy={pending}>
        {pending ? t.checking : t.checkNow}
      </IconText>
    </button>
  );
}

export interface CareerOption {
  code: string;
  title: string;
  unit: string;
  chosen: boolean;
}

/**
 * One field of study: what students see now, and the proposals as a list to tick and save together. A field nobody has
 * decided opens on the list; a decided one shows its careers, with the list behind "Change".
 */
export function CareerField({ locale, nec, name, programmes, options, waiting, t }: {
  locale: string;
  nec: string;
  name: string;
  programmes: string[];
  options: CareerOption[];
  waiting: boolean;
  t: T;
}) {
  const saved = options.filter((o) => o.chosen);
  const [editing, setEditing] = useState(waiting);
  const [all, setAll] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(saved.map((o) => o.code)));
  const [pending, start] = useTransition();
  const changed = ticked.size !== saved.length || saved.some((o) => !ticked.has(o.code));

  const save = (chosen: string[]) =>
    start(async () => {
      const r = await saveCareers(locale, { nec, chosen });
      if (!r.ok) return toast(t.saveError, 'bad');
      setTicked(new Set(chosen));
      setEditing(false);
      toast(chosen.length ? format(t.saved, { n: chosen.length, field: name }) : format(t.savedNearest, { field: name }));
    });
  const toggle = (code: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  const close = () => {
    setTicked(new Set(saved.map((o) => o.code)));
    setEditing(false);
  };

  return (
    <section aria-labelledby={`field-${nec}`} className={`rounded-[14px] border bg-white ${waiting ? 'border-yellow' : 'border-line'}`}>
      <div className="flex items-start gap-3 p-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <h2 id={`field-${nec}`} className="text-[15px] font-semibold">
            {name}
          </h2>
          <p className="truncate text-[13px] text-muted" title={programmes.join(', ')}>
            {format(t.programmes, { n: programmes.length })}
            {programmes.length > 0 && `: ${programmes.join(', ')}`}
          </p>
        </div>
        {!editing && options.length > 0 && (
          <button type="button" onClick={() => setEditing(true)} aria-label={`${t.change}: ${name}`} className={buttonClass('secondary', 'sm')}>
            <IconText icon="pencil">{t.change}</IconText>
          </button>
        )}
      </div>

      {!editing ? (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-4 sm:px-5">
          <span className="mr-1 text-[13px] text-muted">{t.studentsSee}</span>
          {saved.length ? (
            saved.map((o) => (
              <Chip key={o.code} tone="ok">
                <span className="truncate">{o.title}</span>
              </Chip>
            ))
          ) : (
            <Chip>{t.nearest}</Chip>
          )}
        </div>
      ) : (
        <>
          <fieldset disabled={pending} className="px-4 pb-4 sm:px-5">
            <legend className="pb-2 text-sm font-medium">{t.question}</legend>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {options.slice(0, all ? undefined : Math.max(FIRST, saved.length)).map((o) => {
                const on = ticked.has(o.code);
                return (
                  <li key={o.code}>
                    <label className={`flex h-full min-h-12 cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2 transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-info/50 ${on ? 'border-ok bg-ok-soft' : 'border-line hover:border-navy/30'}`}>
                      <input type="checkbox" checked={on} onChange={() => toggle(o.code)} className="size-[18px] shrink-0 accent-navy outline-none" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-snug">{o.title}</span>
                        <span className="block truncate text-[12px] text-muted">{o.unit}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {!all && options.length > Math.max(FIRST, saved.length) && (
              <button type="button" onClick={() => setAll(true)} className={`mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-sm text-sm font-semibold text-info hover:underline ${focusRing}`}>
                <AdminIcon name="chevronDown" size={15} />
                {format(t.more, { n: options.length - Math.max(FIRST, saved.length) })}
              </button>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 sm:px-5">
            {waiting ? (
              <button type="button" disabled={pending} onClick={() => save([])} className={buttonClass('secondary')}>
                {t.keepNearest}
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={close} className={buttonClass('secondary')}>
                {t.cancel}
              </button>
            )}
            <button type="button" disabled={pending || !changed} onClick={() => save([...ticked])} className={buttonClass('primary')}>
              <IconText icon="check" busy={pending}>
                {ticked.size ? format(t.save, { n: ticked.size }) : t.saveNone}
              </IconText>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
