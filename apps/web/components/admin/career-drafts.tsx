'use client';

import { useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { keepNearestForAll, prepareDrafts, saveCareers } from '@/lib/admin/career-draft-actions';
import { careerSuggestions, careerView, type CareerFieldView, type CareerFilter } from '@/lib/admin/careers';
import { pageOf } from '@/lib/admin/list-params';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { Modal } from '@/components/ui/modal';
import { AdminIcon } from './icons';
import { SearchSuggest } from './search-suggest';
import { toast } from './toast';
import { Chip, EmptyState, IconText, Pagination, buttonClass, focusRing } from './ui';

type T = Dictionary['admin']['careerDrafts'];

/** Proposals shown before "more": the closest ones. */
const FIRST = 8;
/**
 * Fields on one page of the list: as many cards as fit the screen's height under the heading, search and filters
 * (about 112px each), from 4 to 8; 6 before the browser is known.
 */
const PAGE = 6;
const CARD = 112;
const ABOVE = 300;
const fitting = () => Math.min(8, Math.max(4, Math.floor((window.innerHeight - ABOVE) / CARD)));
const onResize = (change: () => void) => {
  window.addEventListener('resize', change);
  return () => window.removeEventListener('resize', change);
};
const WIDE = '(min-width: 1024px)';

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

const sameSet = (a: ReadonlySet<string>, b: readonly string[]) => a.size === b.length && b.every((x) => a.has(x));

/**
 * The fields of study as a list on the left and the chosen one on the right (a full-screen panel on a phone): what
 * students see now and the proposed careers as chips to add. Ticks not saved yet are kept per field, so moving to
 * another field and back loses nothing; saving a field that waited moves on to the next one.
 */
export function CareerFields({ locale, fields, t, paging }: { locale: string; fields: CareerFieldView[]; t: T; paging: Dictionary['admin']['pagination'] }) {
  const [page, setPage] = useState(1);
  const size = useSyncExternalStore(onResize, fitting, () => PAGE);
  const top = useRef<HTMLDivElement>(null);
  const waiting = fields.filter((f) => f.waiting);
  // Undefined follows the list by itself: what is left to choose, when some is.
  const [filter, setFilter] = useState<CareerFilter>();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string>();
  const [sheet, setSheet] = useState(false);
  const [ticks, setTicks] = useState<Record<string, ReadonlySet<string>>>({});
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const has = (f: CareerFieldView) => f.options.some((o) => o.chosen);
  const counts = { all: fields.length, waiting: waiting.length, chosen: fields.filter(has).length, nearest: fields.filter((f) => !f.waiting && !has(f)).length };
  // A search with no filter chosen looks through every field; everything decided goes back to all of them.
  const shownFilter = filter ? (counts[filter] ? filter : 'all') : !q.trim() && waiting.length && waiting.length < fields.length ? 'waiting' : 'all';
  const found = careerView(fields, shownFilter, q, 'waiting');
  const shown = pageOf(found, page, size);
  const current = fields.find((f) => f.nec === picked) ?? shown.items[0];
  const saved = (f: CareerFieldView) => f.options.filter((o) => o.chosen).map((o) => o.code);
  const ticked = (f: CareerFieldView): ReadonlySet<string> => ticks[f.nec] ?? new Set(saved(f));
  const unsaved = (f: CareerFieldView) => !sameSet(ticked(f), saved(f));

  const open = (f: CareerFieldView) => {
    setPicked(f.nec);
    if (!window.matchMedia(WIDE).matches) setSheet(true);
  };
  const forget = (nec: string) => setTicks((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== nec)));

  const detail = current && (
    <FieldDetail
      key={current.nec}
      locale={locale}
      field={current}
      ticked={ticked(current)}
      onTick={(next) => setTicks((all) => ({ ...all, [current.nec]: next }))}
      onSaved={() => {
        forget(current.nec);
        // The next field still waiting, so a long list is worked through without looking for what is left.
        const next = current.waiting ? found.find((f) => f.waiting && f.nec !== current.nec) : undefined;
        if (next) setPicked(next.nec);
        else setSheet(false);
      }}
      t={t}
    />
  );

  return (
    <div ref={top} className="flex scroll-mt-20 flex-col gap-3">
      <SearchSuggest
        value={q}
        onChange={(value) => {
          setQ(value);
          setPage(1);
        }}
        // A suggestion can be a field outside the filter, which would show an empty list.
        onChoose={() => setFilter('all')}
        suggestions={careerSuggestions(fields, q).map((s) => ({ text: s.text, kind: t.kinds[s.kind] }))}
        label={t.search}
        hint={t.searchHint}
        className="min-w-0 sm:max-w-[420px]"
      />
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div role="group" aria-label={t.filter} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {(['all', 'waiting', 'chosen', 'nearest'] as const)
            .filter((key) => key === 'all' || counts[key] > 0)
            .map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={shownFilter === key}
                onClick={() => {
                  setFilter(key);
                  setPage(1);
                }}
                className={`inline-flex h-9 flex-none items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors duration-150 ${focusRing} ${shownFilter === key ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-navy/30'}`}
              >
                {t.filters[key]}
                <span className={`tabular-nums ${shownFilter === key ? 'text-white/70' : 'text-muted'}`}>{counts[key]}</span>
              </button>
            ))}
        </div>
        {waiting.length > 1 && (
          <button type="button" onClick={() => setConfirming(true)} className={`${buttonClass('secondary', 'sm')} self-start lg:ml-auto lg:self-center`}>
            {format(t.nearestAll, { n: waiting.length })}
          </button>
        )}
      </div>

      {found.length === 0 ? (
        <EmptyState icon="search" text={t.noMatch} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2" aria-label={t.filter}>
              {shown.items.map((f) => {
                const on = f.nec === current?.nec;
                const n = saved(f).length;
                return (
                  <li key={f.nec}>
                    <button
                      type="button"
                      onClick={() => open(f)}
                      aria-current={on ? 'true' : undefined}
                      className={`flex w-full items-start gap-3 rounded-[14px] border bg-white p-4 text-left transition-colors duration-150 ${focusRing} ${on ? 'lg:border-navy lg:shadow-[0_0_0_1px_var(--color-navy)]' : 'border-line hover:border-navy/30'}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[15px] font-semibold leading-snug ${on ? 'lg:text-info-ink' : ''}`}>{f.name}</span>
                        <span className="mt-0.5 block text-[13px] text-muted">{format(t.programmes, { n: f.programmes.length })}</span>
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          {f.waiting ? <Chip tone="warn">{t.filters.waiting}</Chip> : n ? <Chip tone="ok" icon="check">{format(t.chosenCount, { n })}</Chip> : <Chip>{t.nearest}</Chip>}
                          {unsaved(f) && <Chip tone="info">{t.unsaved}</Chip>}
                        </span>
                      </span>
                      <AdminIcon name="chevronRight" size={16} className="mt-1 text-muted lg:hidden" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={shown.page}
              pageSize={size}
              total={found.length}
              unit={t.fieldsUnit}
              compact
              href={(p) => () => {
                setPage(p);
                top.current?.scrollIntoView({ block: 'start' });
              }}
              t={paging}
            />
          </div>
          {/* Beside the list on a wide screen; on a phone the same panel opens over it. */}
          <div className="sticky top-3 hidden lg:block">{detail}</div>
        </div>
      )}

      <Modal open={sheet} onClose={() => setSheet(false)} side closeLabel={t.close} title={current?.name ?? ''}>
        {detail}
      </Modal>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        alert
        busy={pending}
        icon={<AdminIcon name="briefcase" size={20} />}
        title={format(t.nearestAllTitle, { n: waiting.length })}
        description={t.nearestAllBody}
        footer={
          <>
            <button type="button" disabled={pending} onClick={() => setConfirming(false)} className={buttonClass('secondary')}>
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={pending}
              data-autofocus
              onClick={() =>
                start(async () => {
                  const n = waiting.length;
                  const r = await keepNearestForAll(locale, waiting.map((f) => f.nec));
                  setConfirming(false);
                  setPicked(undefined);
                  toast(r.ok ? format(t.nearestAllDone, { n }) : t.saveError, r.ok ? 'ok' : 'bad');
                })
              }
              className={buttonClass('primary')}
            >
              <IconText icon="check" busy={pending}>
                {t.keepNearest}
              </IconText>
            </button>
          </>
        }
      />
    </div>
  );
}

/** One field: what students see now, and the proposed careers as chips to add or take away, saved together. */
function FieldDetail({ locale, field, ticked, onTick, onSaved, t }: {
  locale: string;
  field: CareerFieldView;
  ticked: ReadonlySet<string>;
  onTick: (next: ReadonlySet<string>) => void;
  onSaved: () => void;
  t: T;
}) {
  const { nec, name, programmes, options, waiting, group } = field;
  const saved = options.filter((o) => o.chosen);
  const [all, setAll] = useState(false);
  const [pending, start] = useTransition();
  const changed = !sameSet(ticked, saved.map((o) => o.code));
  const groupName = group ? `${group.name} (${group.code})` : nec.slice(0, 3);
  // Chosen ones first, then the closest proposals.
  const ordered = [...options].sort((a, b) => Number(ticked.has(b.code)) - Number(ticked.has(a.code)));
  const limit = Math.max(FIRST, ticked.size);

  const save = (chosen: string[]) =>
    start(async () => {
      const r = await saveCareers(locale, { nec, chosen });
      if (!r.ok) return toast(t.saveError, 'bad');
      onSaved();
      toast(chosen.length ? format(t.saved, { n: chosen.length, field: name }) : format(t.savedNearest, { field: name }));
    });
  const toggle = (code: string) => {
    const next = new Set(ticked);
    if (!next.delete(code)) next.add(code);
    onTick(next);
  };

  return (
    <section aria-labelledby={`field-${nec}`} className="flex flex-col rounded-[14px] border border-line bg-white max-lg:border-0">
      <div className="flex flex-col gap-1 p-5 max-lg:px-0 max-lg:pt-0">
        <h2 id={`field-${nec}`} className="text-[20px] font-bold leading-tight max-lg:sr-only">
          {name}
        </h2>
        <p className="text-[13px] text-muted">
          {format(t.necCode, { code: nec })} · {format(t.programmes, { n: programmes.length })}
        </p>
        {programmes.length > 0 && (
          <details className="group mt-1 text-[13px]">
            <summary className={`inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-semibold text-info-ink hover:underline ${focusRing}`}>
              {format(t.seeProgrammes, { n: programmes.length })}
              <AdminIcon name="chevronDown" size={14} className="transition-transform group-open:rotate-180" />
            </summary>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-navy">
              {programmes.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-line p-5 max-lg:px-0">
        <h3 className="text-sm font-semibold">{t.studentsSee}</h3>
        {saved.length ? (
          <div className="flex flex-wrap gap-1.5">
            {saved.map((o) => (
              <Chip key={o.code} tone="ok">
                <span className="truncate">{o.title}</span>
              </Chip>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-muted">{format(t.nearestExplain, { group: groupName })}</p>
        )}
      </div>

      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3 border-t border-line p-5 max-lg:px-0">
        <div className="flex flex-col gap-0.5">
          <legend className="float-left text-sm font-semibold">{t.question}</legend>
          <span className="clear-left text-[13px] text-muted">{t.chipHint}</span>
        </div>
        {options.length === 0 ? (
          <p className="text-[13px] text-muted">{t.noOptions}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {ordered.slice(0, all ? undefined : limit).map((o) => {
              const on = ticked.has(o.code);
              return (
                <li key={o.code} className="min-w-0 max-w-full">
                  <button
                    type="button"
                    aria-pressed={on}
                    title={o.unit}
                    onClick={() => toggle(o.code)}
                    className={`inline-flex min-h-10 max-w-full items-center gap-2 rounded-full border-2 px-4 text-left text-[13px] font-semibold transition-colors duration-150 ${focusRing} ${on ? 'border-ok bg-ok-soft text-ok-ink' : 'border-navy/20 bg-white text-navy hover:border-navy/50'}`}
                  >
                    {on && <AdminIcon name="check" size={14} />}
                    <span className="min-w-0">{o.title}</span>
                    {!on && <AdminIcon name="plus" size={14} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!all && options.length > limit && (
          <button type="button" onClick={() => setAll(true)} className={`inline-flex min-h-10 items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-info-ink underline underline-offset-2 ${focusRing}`}>
            {format(t.more, { n: options.length - limit })}
            <AdminIcon name="chevronDown" size={15} />
          </button>
        )}
      </fieldset>

      {options.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4 max-lg:sticky max-lg:bottom-0 max-lg:bg-white max-lg:px-0">
          {(waiting || saved.length > 0) && (
            <button type="button" disabled={pending} onClick={() => save([])} className={buttonClass('secondary')}>
              {t.keepNearest}
            </button>
          )}
          <button type="button" disabled={pending || !changed || ticked.size === 0} onClick={() => save([...ticked])} className={buttonClass('primary')}>
            <IconText icon="check" busy={pending}>
              {ticked.size ? format(t.save, { n: ticked.size }) : t.pickFirst}
            </IconText>
          </button>
        </div>
      )}
    </section>
  );
}
