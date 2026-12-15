'use client';

import { useRef, useState, useTransition } from 'react';
import { keepNearestForAll, prepareDrafts, saveCareers } from '@/lib/admin/career-draft-actions';
import { CAREER_SORTS, careerSuggestions, careerView, type CareerFieldView, type CareerFilter, type CareerSort } from '@/lib/admin/careers';
import { pageOf } from '@/lib/admin/list-params';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/modal';
import { AdminIcon } from './icons';
import { SearchSuggest } from './search-suggest';
import { toast } from './toast';
import { Chip, EmptyState, IconText, Pagination, buttonClass, focusRing } from './ui';

type T = Dictionary['admin']['careerDrafts'];

/** Proposals shown before "more": the closest ones. */
const FIRST = 6;
/** Careers named on a closed field; the rest are counted. */
const NAMED = 5;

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

/**
 * The fields of study, one open at a time. The first undecided field is open; saving it opens the next, so a long
 * list is worked through without scrolling or looking for what is left.
 */
export function CareerFields({ locale, fields, t, paging }: { locale: string; fields: CareerFieldView[]; t: T; paging: Dictionary['admin']['pagination'] }) {
  const [sort, setSort] = useState<CareerSort>('waiting');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const top = useRef<HTMLDivElement>(null);
  const sorted = careerView(fields, 'all', '', sort);
  const waiting = sorted.filter((f) => f.waiting);
  // Undefined follows the list by itself: what is left to choose, and the first of it open.
  const [filter, setFilter] = useState<CareerFilter>();
  const [q, setQ] = useState('');
  const [picked, setOpen] = useState<string | null>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const counts = { all: fields.length, waiting: waiting.length, chosen: fields.filter((f) => f.options.some((o) => o.chosen)).length, nearest: fields.filter((f) => !f.waiting && !f.options.some((o) => o.chosen)).length };
  // Everything decided while looking at what was left: the list goes back to all of them.
  // A search with no filter chosen looks through every field.
  const shownFilter = filter ? (counts[filter] ? filter : 'all') : !q.trim() && waiting.length && waiting.length < fields.length ? 'waiting' : 'all';
  const found = careerView(fields, shownFilter, q, sort);
  const shown = pageOf(found, page, size);
  const visible = new Set(shown.items.map((f) => f.nec));
  const open = picked === undefined ? shown.items.find((f) => f.waiting)?.nec : picked;
  const turnTo = (p: number) => () => {
    setPage(p);
    setOpen(undefined);
    top.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div ref={top} className="flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
          className="min-w-0 flex-1 sm:max-w-[420px]"
        />
        <Dropdown
          label={t.sort}
          hideLabel
          size="sm"
          searchable={false}
          value={sort}
          onChange={(value) => {
            setSort(value as CareerSort);
            setPage(1);
          }}
          options={CAREER_SORTS.map((value) => ({ value, label: t.sorts[value] }))}
          placeholder={t.sort}
          noMatchesLabel={t.noMatch}
          className="sm:w-[230px]"
        />
      </div>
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

      {visible.size === 0 && <EmptyState icon="search" text={t.noMatch} />}
      {sorted.map((f) => (
        // Hidden, not removed: ticks not saved yet survive a search, a filter or a page turn.
        // A saved choice (or new proposals) starts the field's list afresh.
        <div key={`${f.nec}:${f.options.map((o) => o.code + Number(o.chosen)).sort().join()}`} hidden={!visible.has(f.nec)}>
          <CareerField
            locale={locale}
            field={f}
            open={open === f.nec}
            onOpen={() => setOpen(f.nec)}
            onClose={() => setOpen(null)}
            onSaved={() => setOpen(f.waiting ? undefined : null)}
            t={t}
          />
        </div>
      ))}

      <Pagination
        page={shown.page}
        pageSize={size}
        total={found.length}
        href={turnTo}
        sizeHref={(n) => () => {
          setSize(n);
          setPage(1);
        }}
        t={paging}
      />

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
                  setOpen(undefined);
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

/** One field: what students see now, and behind its button the proposals as a list to tick and save together. */
function CareerField({ locale, field, open, onOpen, onClose, onSaved, t }: {
  locale: string;
  field: CareerFieldView;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSaved: () => void;
  t: T;
}) {
  const { nec, name, programmes, options, waiting } = field;
  const saved = options.filter((o) => o.chosen);
  const [all, setAll] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(saved.map((o) => o.code)));
  const [pending, start] = useTransition();
  const changed = ticked.size !== saved.length || saved.some((o) => !ticked.has(o.code));

  const save = (chosen: string[]) =>
    start(async () => {
      const r = await saveCareers(locale, { nec, chosen });
      if (!r.ok) return toast(t.saveError, 'bad');
      setTicked(new Set(chosen));
      onSaved();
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
    onClose();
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
        {!open && changed && <Chip tone="warn">{t.unsaved}</Chip>}
        {!open && options.length > 0 && (
          <button type="button" onClick={onOpen} aria-label={`${waiting ? t.choose : t.change}: ${name}`} className={buttonClass('secondary', 'sm')}>
            <IconText icon={waiting ? 'listChecks' : 'pencil'}>{waiting ? t.choose : t.change}</IconText>
          </button>
        )}
      </div>

      {!open ? (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-4 sm:px-5">
          <span className="mr-1 text-[13px] text-muted">{t.studentsSee}</span>
          {saved.length ? (
            <>
              {saved.slice(0, NAMED).map((o) => (
                <Chip key={o.code} tone="ok">
                  <span className="truncate">{o.title}</span>
                </Chip>
              ))}
              {saved.length > NAMED && <Chip title={saved.slice(NAMED).map((o) => o.title).join(', ')}>{`+${saved.length - NAMED}`}</Chip>}
            </>
          ) : (
            <Chip>{t.nearest}</Chip>
          )}
        </div>
      ) : (
        <>
          <fieldset disabled={pending} className="min-w-0 px-4 pb-4 sm:px-5">
            <legend className="pb-2 text-sm font-medium">{t.question}</legend>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {options.slice(0, all ? undefined : Math.max(FIRST, saved.length)).map((o) => {
                const on = ticked.has(o.code);
                return (
                  <li key={o.code} className="min-w-0">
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
