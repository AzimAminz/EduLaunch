'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { CategoryGroup } from '@/lib/admin/epanduan-text';
import { draftFromEpanduan, startRequirement, type AdminFormState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { CategoryTabs } from './category-tabs';
import { FromField } from './from-field';
import { AdminIcon } from './icons';
import { Menu, menuItemClass } from './menu';
import { NewVersionButton } from './new-version-button';
import { RemoveDraftModal } from './remove-draft-modal';
import { EmptyState, IconText, STATUS_ICON, STATUS_TONE, TONE_SOFT, buttonClass, focusRing } from './ui';

type Status = 'published' | 'draft' | null;

/** One of the programme's routes: its requirements (if written) and the ePanduan text it is written from. */
export interface RouteTab {
  key: string;
  route: string;
  /** The ePanduan category its requirement is for, when the route has more than one. */
  category: string | null;
  name: string;
  /** The candidate categories it is for ("STPM Sains"), shown when a route has more than one tab. */
  detail: string | null;
  status: Status;
  /** Short: "Draf · anda", "Diterbitkan · v1". */
  statusText: string;
  /** The requirement to open, or null when none is written yet. */
  href: string | null;
  /** The stored lines of that requirement, laid out to read. */
  lines: ReactNode;
  /** ePanduan has text for it and nothing is written yet: a draft can be made from that text at once. */
  ready: boolean;
  /** Starts writing requirements for this route (step 1 with the route chosen). */
  startHref: string;
  /** ePanduan categories for this route (empty for a route written without ePanduan). */
  groups: CategoryGroup[];
  /** What deleting the route removes (null when it cannot be deleted). */
  removable: { draftId: string | null; programId: string; entryRoute: string; categories: string[]; name: string } | null;
  /** The requirement its lines can be copied from into another route (null when nothing is written). */
  copyFrom: string | null;
}

/** A route a requirement can be copied into: `route|category` and its name. */
export interface CopyTarget {
  value: string;
  label: string;
}

type Texts = Dictionary['admin']['programme']['requirements'];

function Mark({ status }: { status: Status }) {
  return (
    <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-full ${status ? TONE_SOFT[STATUS_TONE[status]] : 'border border-dashed border-idle text-muted'}`}>
      <AdminIcon name={status ? STATUS_ICON[status] : 'plus'} size={13} />
    </span>
  );
}

/**
 * The programme's requirements by route: the routes on the left with where each stands, and the chosen one on the
 * right with its main action and its lines. A route's ePanduan text stays one press away once it is written.
 */
export function RouteTabs({ locale, programId, tabs, addHref, copyTargets, noMatches, t, m, moreLabel, errors }: {
  locale: Locale;
  programId: string;
  tabs: RouteTab[];
  addHref: string;
  /** Routes without requirements yet, to copy a written one into. */
  copyTargets: CopyTarget[];
  noMatches: string;
  t: Texts;
  m: Dictionary['admin']['institutions']['import'];
  moreLabel: string;
  errors: Dictionary['admin']['errors'];
}) {
  const [active, setActive] = useState(0);
  // The route to remove stays set while the dialog closes, so its text does not vanish mid-animation.
  const [removing, setRemoving] = useState<RouteTab['removable']>(null);
  const [confirming, setConfirming] = useState(false);
  const [copying, setCopying] = useState(false);
  const tab = tabs[Math.min(active, tabs.length - 1)];
  const readyCount = tabs.filter((x) => x.ready).length;
  const add = (
    <Link href={addHref} className={buttonClass(readyCount > 0 || tabs.length ? 'secondary' : 'primary', 'sm')}>
      <IconText icon="plus">{t.manage.add}</IconText>
    </Link>
  );

  if (!tab) return <EmptyState icon="listChecks" text={t.writtenNone} action={add} />;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <div role="tablist" aria-label={t.title} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:flex-col lg:overflow-visible lg:rounded-[14px] lg:border lg:border-line lg:bg-white lg:p-1.5 [&::-webkit-scrollbar]:hidden">
          {tabs.map((x, i) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`flex w-[190px] shrink-0 items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors duration-150 lg:w-full ${focusRing} ${
                i === active ? 'border-navy/30 bg-info-soft/60 max-lg:bg-white max-lg:ring-1 max-lg:ring-navy/30' : 'border-line bg-white hover:bg-bg lg:border-transparent'
              }`}
            >
              <Mark status={x.status} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-semibold">{x.name}</span>
                {x.detail && <span className="truncate text-[12px] text-muted">{x.detail}</span>}
                <span className="truncate text-[12px] text-muted">{x.statusText}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 *:max-lg:flex-1">
          {readyCount > 1 && <DraftFromEpanduan locale={locale} programId={programId} label={format(t.draftAll, { count: readyCount })} errors={errors} />}
          {add}
        </div>
      </div>

      <div role="tabpanel" aria-label={tab.name} className="flex min-w-0 flex-col gap-4 rounded-[14px] border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-[15px] font-semibold">{tab.name}</h2>
            <p className="text-[13px] text-muted">{[tab.detail, tab.statusText].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex items-start gap-2">
            {tab.href ? (
              <>
                {tab.status === 'published' && (
                  <NewVersionButton locale={locale} programId={programId} entryRoute={tab.route} sourceCategory={tab.category} label={t.newVersion} errors={errors} />
                )}
                <Link href={tab.href} className={buttonClass(tab.status === 'published' ? 'secondary' : 'primary', 'sm')}>
                  <IconText icon={tab.status === 'published' ? 'eye' : 'pencil'}>{tab.status === 'published' ? t.view : t.openDraft}</IconText>
                </Link>
              </>
            ) : tab.ready ? (
              <DraftFromEpanduan locale={locale} programId={programId} slot={tab.key} label={t.editFromEpanduan} errors={errors} />
            ) : (
              <Link href={tab.startHref} className={buttonClass('primary', 'sm')}>
                <IconText icon="plus">{t.start}</IconText>
              </Link>
            )}
            {(tab.removable || tab.copyFrom) && (
              <Menu label={moreLabel}>
                {tab.copyFrom && (
                  <button type="button" role="menuitem" onClick={() => setCopying(true)} className={menuItemClass()}>
                    <IconText icon="copy">{t.copyRoute.menu}</IconText>
                  </button>
                )}
                {tab.removable && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRemoving(tab.removable);
                    setConfirming(true);
                  }}
                  className={menuItemClass(true)}
                >
                  <IconText icon="trash">{t.manage.removeRoute}</IconText>
                </button>
                )}
              </Menu>
            )}
          </div>
        </div>
        {tab.lines}
        {tab.groups.length > 0 &&
          (tab.lines ? (
            <details className="group border-t border-line pt-3">
              <summary className={`inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-sm text-[13px] font-semibold text-info hover:underline ${focusRing} [&::-webkit-details-marker]:hidden`}>
                <AdminIcon name="chevronRight" size={13} className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
                {t.epanduanText}
              </summary>
              <div className="mt-3">
                <CategoryTabs key={tab.key} groups={tab.groups} m={m} />
              </div>
            </details>
          ) : (
            <CategoryTabs key={tab.key} groups={tab.groups} m={m} />
          ))}
        {!tab.lines && tab.groups.length === 0 && <p className="text-sm text-muted">{tab.statusText}</p>}
      </div>

      {tab.copyFrom && (
        <CopyToRoute key={tab.key} locale={locale} programId={programId} from={tab.copyFrom} fromName={tab.detail ? `${tab.name} (${tab.detail})` : tab.name} open={copying} onClose={() => setCopying(false)} targets={copyTargets} noMatches={noMatches} t={t.copyRoute} errors={errors} />
      )}
      <RemoveDraftModal locale={locale} open={confirming} target={removing} texts={t.removeModal} errors={errors} onClose={() => setConfirming(false)} />
    </div>
  );
}

/** Makes drafts from ePanduan's text (one route's, or every route without one) and opens the editor for a single one. */
function DraftFromEpanduan({ locale, programId, slot, label, errors }: { locale: Locale; programId: string; slot?: string; label: string; errors: Dictionary['admin']['errors'] }) {
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(draftFromEpanduan, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1">
      <input type="hidden" name="locale" value={locale} />
      <FromField />
      <input type="hidden" name="programId" value={programId} />
      {slot && <input type="hidden" name="slot" value={slot} />}
      <button type="submit" disabled={pending} className={buttonClass('primary', 'sm')}>
        <IconText icon="sparkle" busy={pending}>
          {label}
        </IconText>
      </button>
      {!pending && state.error && (
        <p role="alert" className="text-[12px] text-bad-ink">
          {errors[state.error]}
        </p>
      )}
    </form>
  );
}

/**
 * Copies one route's requirements into another route of the same programme, as a new draft that opens at once: for
 * routes whose requirements are the same, only the route differs.
 */
function CopyToRoute({ locale, programId, from, fromName, open, onClose, targets, noMatches, t, errors }: {
  locale: Locale;
  programId: string;
  from: string;
  fromName: string;
  open: boolean;
  onClose: () => void;
  targets: CopyTarget[];
  noMatches: string;
  t: Texts['copyRoute'];
  errors: Dictionary['admin']['errors'];
}) {
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(startRequirement, {});
  const [target, setTarget] = useState('');
  const [entryRoute = '', category = ''] = target.split('|');
  const formId = `copy-route-${from}`;
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      icon={<AdminIcon name="copy" size={20} />}
      title={t.title}
      description={format(t.intro, { route: fromName })}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={pending} className={buttonClass('secondary')}>
            {t.cancel}
          </button>
          <button type="submit" form={formId} disabled={pending || !target} className={buttonClass('primary')}>
            <IconText icon="copy" busy={pending}>
              {t.submit}
            </IconText>
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <FromField />
        <input type="hidden" name="programId" value={programId} />
        <input type="hidden" name="copyFrom" value={from} />
        <input type="hidden" name="entryRoute" value={entryRoute} />
        {category && <input type="hidden" name="category" value={category} />}
        {targets.length === 0 ? (
          <p className="text-sm text-muted">{t.none}</p>
        ) : (
          <Dropdown label={t.label} value={target} onChange={setTarget} options={targets} placeholder={t.placeholder} noMatchesLabel={noMatches} />
        )}
        {!pending && state.error && (
          <p role="alert" className="text-[13px] text-bad-ink">
            {errors[state.error]}
          </p>
        )}
      </form>
    </Modal>
  );
}
