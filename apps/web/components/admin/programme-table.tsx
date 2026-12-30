import type { ProgrammeRow, ProgrammeSort } from '@/lib/admin/api';
import { hasUnpublished, type HoldReason } from '@/lib/admin/publishable';
import { withFrom } from '@/lib/admin/trail';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { PickPage, PickRow } from './publish-selection';
import { AdminIcon } from './icons';
import { Chip, EmptyState, RowLink, SortLink, StatusChip, listStyle, timeAgo } from './ui';

export interface TableSort {
  sort: ProgrammeSort;
  direction: 'asc' | 'desc';
  /** The list's address sorted by a column in a direction, keeping its filters. */
  href: (sort: ProgrammeSort, direction: 'asc' | 'desc') => string;
}

const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_130px_minmax(150px,220px)_64px_170px_96px]';
/** One institution's programmes: the code first, the campus under the name; merit and last change are on the programme. */
const INSTITUTION_COLUMNS = 'lg:grid-cols-[136px_minmax(0,1fr)_130px_minmax(150px,220px)_150px]';
/** The same, across every institution: the institution goes under the name, and the last change is shown. */
const ALL_COLUMNS = 'lg:grid-cols-[124px_minmax(0,1fr)_120px_minmax(140px,200px)_140px_96px]';
const SHOWN_ROUTES = 4;

/**
 * Programmes as rows: the name opens the programme (the whole row is the link), its level, the entry routes students
 * can already check against as small tags, its average merit, status and when it last changed. On a phone each row
 * stacks. Every link carries `from`, so the programme's breadcrumb returns to this page, sort and filter.
 */
export function ProgrammeTable({ rows, locale, dict, now, sort, from, showInstitution = true, empty, holds, layout = 'full' }: {
  rows: ProgrammeRow[];
  locale: Locale;
  dict: Dictionary;
  now: number;
  sort?: TableSort;
  from: string;
  showInstitution?: boolean;
  /** What to say when no row is shown. */
  empty?: string;
  /** Inside a PublishSelection: rows get a checkbox, and one that is not ready yet says why instead. */
  holds?: Record<string, HoldReason[]>;
  /** "institution": one institution's list, with the programme code and campuses, without merit and last change. */
  layout?: 'full' | 'institution';
}) {
  const t = dict.admin;
  const c = t.programmes.columns;
  const routes: Record<string, string> = dict.requirements.routes;
  const short: Record<string, string> = t.programmes.routeShort;
  if (rows.length === 0) return <EmptyState icon="programme" text={empty ?? t.programmes.empty} />;
  const header = (key: ProgrammeSort, label: string, right = false) =>
    sort ? (
      <SortLink
        label={label}
        active={sort.sort === key}
        direction={sort.direction}
        right={right}
        // The same column again flips the order; another column starts ascending (newest first for "updated").
        href={sort.href(key, sort.sort === key ? (sort.direction === 'asc' ? 'desc' : 'asc') : key === 'updated' ? 'desc' : 'asc')}
      />
    ) : (
      <span className={right ? 'text-right' : ''}>{label}</span>
    );

  const requirementsCell = (p: ProgrammeRow) => (
    <span className="flex flex-wrap items-center gap-1">
      {p.publishedRoutes.slice(0, SHOWN_ROUTES).map((r) => (
        <span key={r} title={routes[r] ?? r} className="rounded-[6px] bg-ok-soft px-1.5 py-0.5 text-[12px] font-semibold text-ok-ink">
          {short[r] ?? r}
        </span>
      ))}
      {p.publishedRoutes.length > SHOWN_ROUTES && (
        <span title={p.publishedRoutes.map((r) => routes[r] ?? r).join(', ')} className="text-[12px] font-semibold text-muted">
          +{p.publishedRoutes.length - SHOWN_ROUTES}
        </span>
      )}
      {p.publishedRoutes.length === 0 && p.openDrafts === 0 && <span className={`text-[13px] ${p.status === 'published' ? 'font-semibold text-warn-ink' : 'text-muted'}`}>{t.programmes.noRequirements}</span>}
      {p.openDrafts > 0 && <span className="rounded-[6px] border border-dashed border-idle px-1.5 py-0.5 text-[12px] font-medium text-idle-ink">{format(t.programmes.openDrafts, { count: p.openDrafts })}</span>}
    </span>
  );
  const statusCell = (p: ProgrammeRow) => (
    <span className="flex flex-wrap items-center gap-1 max-lg:order-first">
      <StatusChip status={p.status} t={t} />
      {p.pendingStatus && (
        <Chip tone="warn" icon="pencil" title={t.programmes.changeHint}>
          {t.programmes.changeBadge}
        </Chip>
      )}
    </span>
  );
  const holdLine = (p: ProgrammeRow) =>
    !!holds?.[p.id]?.length && (
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-warn-ink">
        <AdminIcon name="alert" size={13} className="shrink-0" />
        {holds[p.id]!.map((r) => t.programmes.publish.reasons[r]).join(' · ')}
      </p>
    );

  if (layout === 'institution') {
    const columns = showInstitution ? ALL_COLUMNS : INSTITUTION_COLUMNS;
    /** Under the name: the institution's short name (all institutions only), its campuses and faculty. */
    const sub = (p: ProgrammeRow) => [...(showInstitution ? [p.institutionShortName ?? p.institutionName ?? t.programmes.noInstitution] : []), ...(p.campuses.length > 3 ? [format(t.programmes.campusCount, { n: p.campuses.length })] : p.campuses), ...(p.faculty ? [p.faculty] : [])];
    return (
      <div className={listStyle.shell}>
        <div className={`${listStyle.head} ${columns}`}>
          <span className="flex items-center gap-3">
            {holds && <PickPage label={t.programmes.publish.selectPage} />}
            {header('code', c.code)}
          </span>
          {header('name', c.programme)}
          {header('level', c.level)}
          <span>{c.requirements}</span>
          {header('status', c.status)}
          {showInstitution && header('updated', c.updated, true)}
        </div>
        <ul>
          {rows.map((p) => (
            <li key={p.id} className={`${listStyle.row} ${columns}`}>
              <div className="flex min-w-0 items-start gap-3 max-lg:hidden">
                {holds && <PickRow id={hasUnpublished(p) && !holds[p.id]?.length ? p.id : null} label={format(t.programmes.publish.selectRow, { name: p.name })} />}
                <span className="pt-px font-mono text-[12.5px] text-muted">{p.programCode ?? '—'}</span>
              </div>
              <div className="flex min-w-0 items-start gap-3">
                {holds && (
                  <span className="lg:hidden">
                    <PickRow id={hasUnpublished(p) && !holds[p.id]?.length ? p.id : null} label={format(t.programmes.publish.selectRow, { name: p.name })} />
                  </span>
                )}
                <div className="min-w-0 text-[15px] leading-snug lg:text-sm">
                  <RowLink href={withFrom(`/${locale}/admin/program/${p.id}`, from)}>{p.name}</RowLink>
                  {sub(p).length > 0 && (
                    <p className={listStyle.sub} title={showInstitution ? (p.institutionName ?? undefined) : undefined}>
                      {sub(p).join(' · ')}
                    </p>
                  )}
                  {holdLine(p)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 lg:contents">
                {p.programCode && <span className="font-mono text-[12.5px] text-muted lg:hidden">{p.programCode}</span>}
                <span className="text-[13px] text-muted lg:text-navy">{dict.levels[p.studyLevel]}</span>
                {requirementsCell(p)}
                {statusCell(p)}
                {showInstitution && <span className="hidden text-right text-[13px] tabular-nums text-muted lg:block">{timeAgo(p.updatedAt, now, t)}</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className={listStyle.shell}>
      <div className={`${listStyle.head} ${COLUMNS}`}>
        <span className="flex items-center gap-3">
          {holds && <PickPage label={t.programmes.publish.selectPage} />}
          {header('name', c.programme)}
        </span>
        {header('level', c.level)}
        <span>{c.requirements}</span>
        <span className="text-right">{c.merit}</span>
        {header('status', c.status)}
        {header('updated', c.updated, true)}
      </div>
      <ul>
        {rows.map((p) => (
          <li key={p.id} className={`${listStyle.row} ${COLUMNS}`}>
            <div className="flex min-w-0 items-start gap-3">
              {holds && <PickRow id={hasUnpublished(p) && !holds[p.id]?.length ? p.id : null} label={format(t.programmes.publish.selectRow, { name: p.name })} />}
              <div className="min-w-0 text-[15px] leading-snug lg:text-sm">
                <RowLink href={withFrom(`/${locale}/admin/program/${p.id}`, from)}>{p.name}</RowLink>
                {showInstitution && <p className={listStyle.sub}>{p.institutionName ?? t.programmes.noInstitution}</p>}
                {!!holds?.[p.id]?.length && (
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-warn-ink">
                    <AdminIcon name="alert" size={13} className="shrink-0" />
                    {holds[p.id]!.map((r) => t.programmes.publish.reasons[r]).join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 lg:contents">
            <span className="text-[13px] text-muted lg:text-navy">{dict.levels[p.studyLevel]}</span>
            <span className="flex flex-wrap items-center gap-1">
              {p.publishedRoutes.slice(0, SHOWN_ROUTES).map((r) => (
                <span key={r} title={routes[r] ?? r} className="rounded-[6px] bg-ok-soft px-1.5 py-0.5 text-[12px] font-semibold text-ok-ink">
                  {short[r] ?? r}
                </span>
              ))}
              {p.publishedRoutes.length > SHOWN_ROUTES && (
                <span title={p.publishedRoutes.map((r) => routes[r] ?? r).join(', ')} className="text-[12px] font-semibold text-muted">
                  +{p.publishedRoutes.length - SHOWN_ROUTES}
                </span>
              )}
              {p.publishedRoutes.length === 0 && p.openDrafts === 0 && <span className={`text-[13px] ${p.status === 'published' ? 'font-semibold text-warn-ink' : 'text-muted'}`}>{t.programmes.noRequirements}</span>}
              {p.openDrafts > 0 && <span className="rounded-[6px] border border-dashed border-idle px-1.5 py-0.5 text-[12px] font-medium text-idle-ink">{format(t.programmes.openDrafts, { count: p.openDrafts })}</span>}
            </span>
            {/* The newest average merit from ePanduan, with its intake year in the tooltip; a dash when there is none. */}
            <span title={p.averageMerit ? String(p.averageMerit.intakeYear) : undefined} className={`text-right text-sm tabular-nums ${p.averageMerit ? 'hidden font-semibold lg:block' : 'hidden text-muted lg:block'}`}>
              {p.averageMerit ? p.averageMerit.value.toFixed(2) : '—'}
            </span>
            <span className="flex flex-wrap items-center gap-1 max-lg:order-first">
              <StatusChip status={p.status} t={t} />
              {p.pendingStatus && (
                <Chip tone="warn" icon="pencil" title={t.programmes.changeHint}>
                  {t.programmes.changeBadge}
                </Chip>
              )}
            </span>
            </div>
            <span className="hidden text-right text-[13px] tabular-nums text-muted lg:block">{timeAgo(p.updatedAt, now, t)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
