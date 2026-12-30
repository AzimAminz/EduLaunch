'use client';

import { useRef, useState, type ReactNode } from 'react';
import { startRequirement, type AdminFormState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { Dropdown } from '@/components/ui/dropdown';
import { useFormAction } from '@/components/ui/use-form-action';
import { FormAlert } from '@/components/auth/fields';
import { AdminIcon } from './icons';
import { ButtonLink, Chip, IconText, buttonClass, focusRing } from './ui';
import { FromField } from './from-field';

export interface RouteChoice {
  /** Unique per option: the route, plus the ePanduan category it is filled from. */
  key: string;
  route: string;
  /** The ePanduan candidate category the requirement is for, null when written without one. */
  category: string | null;
  /** ePanduan category (`jenprog:category`) the editor fills the draft from. */
  fill?: string;
  label: string;
  /** The ePanduan categories it is filled from ("STPM Sains · STPM Sastera"). */
  detail: string | null;
  /** What exists for this route already. */
  state: 'draft' | 'published' | null;
  /** The published version's number, when there is one. */
  version: number | null;
}

type Texts = Dictionary['admin']['requirement']['chooser'];
type Start = 'epanduan' | 'copy' | 'empty';

const CARD = 'rounded-[14px] border border-line bg-white p-4 sm:p-5';

/**
 * Step 1: which route the requirements are for. The routes are a list on the left (the unusual ones folded away);
 * beside it, what exists for the chosen route and how its draft starts. Going on creates the draft, or opens the one
 * in progress. On a phone the second part sits under the list.
 */
export function RouteChooser({ locale, programId, groups, initial, copies, cancelHref, t, errors, noMatches, children }: {
  locale: Locale;
  programId: string;
  /** `folded` groups open on request, with their `note` above the routes. */
  groups: Array<{ title: string; note?: string; choices: RouteChoice[]; folded?: boolean }>;
  /** The choice already made (from a route's tab). */
  initial?: string;
  /** Approved requirements of other programmes of the institution, by route, that can be copied. */
  copies: Record<string, Array<{ value: string; label: string }>>;
  cancelHref: string;
  t: Texts;
  errors: Dictionary['admin']['errors'];
  noMatches: string;
  /** Shown above the list (the steps). */
  children?: ReactNode;
}) {
  const shown = groups.filter((g) => g.choices.length);
  const [chosen, setChosen] = useState<RouteChoice | null>(() => shown.flatMap((g) => g.choices).find((c) => c.key === initial) ?? null);
  // A folded group is open from the start when it holds the choice already made, or is the only one.
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set(shown.filter((g) => shown.length === 1 || g.choices.some((c) => c.key === initial)).map((g) => g.title)));
  const toggle = (title: string) => setUnfolded((x) => (x.has(title) ? new Set([...x].filter((y) => y !== title)) : new Set(x).add(title)));
  // How the draft starts: from the ePanduan text, a copy of approved requirements, or empty.
  const [start, setStart] = useState<Start | null>(null);
  const [copyFrom, setCopyFrom] = useState('');
  const [missing, setMissing] = useState(false);
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(startRequirement, {});
  const next = useRef<HTMLDivElement>(null);

  // Only a route with nothing yet can start in different ways: a draft is continued, and a new version starts from
  // the published one.
  const fresh = !!chosen && chosen.state === null;
  const canCopy = fresh && (copies[chosen.route]?.length ?? 0) > 0;
  const how: Start = start === 'copy' && canCopy ? 'copy' : start === 'empty' || !chosen?.fill ? 'empty' : 'epanduan';
  const starts = (
    !fresh
      ? []
      : [
          chosen.fill && { value: 'epanduan', label: t.startEpanduan, detail: chosen.detail },
          canCopy && { value: 'copy', label: t.startCopy, detail: t.startCopyDetail },
          { value: 'empty', label: t.startEmpty, detail: t.startEmptyDetail },
        ].filter(Boolean)
  ) as Array<{ value: Start; label: string; detail: string | null }>;

  const choose = (c: RouteChoice) => {
    setChosen(c);
    setStart(null);
    setCopyFrom('');
    setMissing(false);
    // On a phone the next part is under the list: bring it into view.
    requestAnimationFrame(() => next.current?.scrollIntoView({ block: 'nearest' }));
  };

  return (
    <form
      onSubmit={(e) => {
        if (!chosen || (how === 'copy' && !copyFrom)) {
          e.preventDefault();
          setMissing(true);
          return;
        }
        onSubmit(e);
      }}
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_380px]"
    >
      <input type="hidden" name="locale" value={locale} />
      <FromField />
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="entryRoute" value={chosen?.route ?? ''} />
      {chosen?.category && <input type="hidden" name="category" value={chosen.category} />}
      {/* A draft in progress takes the ePanduan text only while it is still empty (the editor decides). */}
      {chosen?.fill && how === 'epanduan' && <input type="hidden" name="fill" value={chosen.fill} />}
      {how === 'copy' && copyFrom && <input type="hidden" name="copyFrom" value={copyFrom} />}

      <div className={`flex min-w-0 flex-col gap-5 ${CARD}`}>
        {children}
        {shown.map((group) => {
          const open = !group.folded || unfolded.has(group.title);
          return (
            <fieldset key={group.title} className="min-w-0">
              <legend className={group.folded ? 'w-full' : 'mb-2 text-[13px] font-semibold text-muted'}>
                {group.folded ? (
                  <button type="button" aria-expanded={open} onClick={() => toggle(group.title)} className={`-ml-1.5 flex min-h-10 items-center gap-1.5 rounded-[8px] px-1.5 text-[13px] font-semibold text-navy hover:bg-bg ${focusRing}`}>
                    <AdminIcon name="chevronDown" size={16} className={`transition-transform duration-150 motion-reduce:transition-none ${open ? '' : '-rotate-90'}`} />
                    {group.title}
                    <span className="font-medium text-muted">({group.choices.length})</span>
                  </button>
                ) : (
                  group.title
                )}
              </legend>
              {open && group.note && <p className="mb-2 text-[13px] leading-snug text-muted">{group.note}</p>}
              {open && (
                <div className={`overflow-hidden rounded-[12px] border border-line ${group.folded && !group.note ? 'mt-1' : ''}`}>
                  {group.choices.map((c) => (
                    <RouteRow key={c.key} choice={c} on={chosen?.key === c.key} onChoose={() => choose(c)} t={t} />
                  ))}
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      <div ref={next} className={`flex min-w-0 scroll-mb-24 flex-col gap-4 lg:sticky lg:top-6 ${CARD}`}>
        <div aria-live="polite" className="flex flex-col gap-1">
          {chosen && <p className="text-[12px] font-medium text-muted">{t.chosen}</p>}
          <h2 className="text-lg font-bold leading-snug text-navy">{chosen?.label ?? t.required}</h2>
          <p className="text-sm text-muted">
            {!chosen ? t.emptyDetail : chosen.state === 'draft' ? t.isDraft : chosen.state === 'published' ? format(t.isPublished, { n: chosen.version ?? 1 }) : t.isNew}
          </p>
        </div>
        {starts.length > 1 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-[13px] font-semibold text-muted">{t.startTitle}</legend>
            <div className="overflow-hidden rounded-[12px] border border-line">
              {starts.map((o) => (
                <label key={o.value} className={`${ROW} items-start ${how === o.value ? 'bg-info-soft/70' : 'hover:bg-bg'}`}>
                  <input type="radio" name="start" checked={how === o.value} onChange={() => setStart(o.value)} className="mt-0.5 size-4 shrink-0 accent-navy" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-semibold">{o.label}</span>
                    {o.detail && <span className="text-[13px] leading-snug text-muted">{o.detail}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {how === 'copy' && chosen && (
          <Dropdown label={t.copyLabel} value={copyFrom} onChange={setCopyFrom} options={copies[chosen.route]!} placeholder={t.copyPlaceholder} noMatchesLabel={noMatches} />
        )}
        <FormAlert>{!pending && state.error ? errors[state.error] : missing && !chosen ? t.required : missing && how === 'copy' && !copyFrom ? t.copyRequired : undefined}</FormAlert>
        <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
          <ButtonLink href={cancelHref}>{t.cancel}</ButtonLink>
          <button type="submit" disabled={pending || !chosen} className={buttonClass('primary')}>
            <IconText icon="arrowRight" busy={pending}>
              {t.next}
            </IconText>
          </button>
        </div>
      </div>
    </form>
  );
}

const ROW = 'flex min-h-12 cursor-pointer gap-3 border-t border-line px-3.5 py-3 transition-colors duration-150 first:border-t-0 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-info/50';

/** One route: its name, the ePanduan categories under it, and at the end what exists for it already. */
function RouteRow({ choice: c, on, onChoose, t }: { choice: RouteChoice; on: boolean; onChoose: () => void; t: Texts }) {
  return (
    <label className={`${ROW} items-center ${on ? 'bg-info-soft/70' : 'bg-white hover:bg-bg'}`}>
      <input type="radio" name="choice" value={c.key} checked={on} onChange={onChoose} className="size-4 shrink-0 accent-navy" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">{c.label}</span>
        {c.detail && <span className="text-[13px] leading-snug text-muted">{c.detail}</span>}
      </span>
      {c.state && (
        <Chip tone={c.state === 'draft' ? 'warn' : 'ok'} icon={c.state === 'draft' ? 'pencil' : 'check'}>
          {c.state === 'draft' ? t.hasDraft : t.hasPublished}
        </Chip>
      )}
    </label>
  );
}
