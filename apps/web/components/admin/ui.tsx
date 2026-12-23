import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ReviewStatus } from '@/lib/admin/api';
import type { Crumb } from '@/lib/admin/trail';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { AdminIcon, type AdminIconName } from './icons';
import { FilterSelect } from './filter-select';
import { PageJump } from './page-jump';
import { RetryButton } from './retry-button';
import { ScrollToCurrent } from './scroll-to-current';

type AdminDict = Dictionary['admin'];

/**
 * The admin panel's design system: every admin page is built from the pieces in this file (and the charts in
 * `charts.tsx`). One radius for surfaces (14px) and one for controls (10px), five status tones with one meaning each,
 * and one filled button per screen.
 */

/** ok: live or complete. info: waiting for someone. warn: needs a look. bad: refused, failed or destructive. idle: not started. */
export type Tone = 'ok' | 'info' | 'warn' | 'bad' | 'idle';

export const TONE_SOFT: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok-ink',
  info: 'bg-info-soft text-info-ink',
  warn: 'bg-warn-soft text-warn-ink',
  bad: 'bg-bad-soft text-bad-ink',
  idle: 'bg-idle-soft text-idle-ink',
};
export const TONE_MARK: Record<Tone, string> = { ok: 'bg-ok', info: 'bg-info', warn: 'bg-warn', bad: 'bg-bad', idle: 'bg-idle' };
export const TONE_TEXT: Record<Tone, string> = { ok: 'text-ok', info: 'text-info', warn: 'text-warn', bad: 'text-bad', idle: 'text-idle' };

export const STATUS_TONE: Record<ReviewStatus, Tone> = { draft: 'idle', published: 'ok', archived: 'idle' };
export const STATUS_ICON: Record<ReviewStatus, AdminIconName> = { draft: 'pencil', published: 'check', archived: 'archive' };

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'danger' | 'dangerSolid' | 'ghost';

// One filled action per screen, in navy; yellow stays the brand's. `accent` is the same as the primary.
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-navy text-white hover:bg-navy/90',
  accent: 'bg-navy text-white hover:bg-navy/90',
  secondary: 'border border-line bg-white text-navy hover:border-navy/30 hover:bg-bg',
  danger: 'border border-bad/40 bg-white text-bad-ink hover:bg-bad-soft',
  dangerSolid: 'bg-bad text-white hover:bg-bad/90',
  ghost: 'text-navy hover:bg-navy/[0.06]',
};

export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50';

/** One look for every admin button and button-like link. Motion is skipped when the reader asks for reduced motion. */
export function buttonClass(variant: ButtonVariant = 'secondary', size: 'md' | 'sm' = 'md'): string {
  return [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-semibold',
    'transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
    `${focusRing} focus-visible:ring-offset-2`,
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
    size === 'md' ? 'h-11 px-4 text-sm lg:h-10' : 'h-9 px-3 text-[13px] lg:h-8',
    VARIANT[variant],
  ].join(' ');
}

/** A button with only an icon; it always needs an `aria-label`. */
export const iconButtonClass = `inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] text-navy transition-colors duration-150 hover:bg-navy/[0.06] disabled:opacity-30 lg:size-9 ${focusRing}`;

/** The look of every text field, select and textarea written in the admin panel. */
export const fieldClass =
  'w-full min-w-0 rounded-[10px] border border-[#9aa3b2] bg-white px-3.5 py-2.5 text-[15px] font-normal text-navy outline-none transition-colors placeholder:text-muted/80 focus:border-navy focus:ring-2 focus:ring-navy/15 aria-invalid:border-bad';

/** Icon and text inside a button; the icon turns into a spinner while the action runs. */
export function IconText({ icon, children, busy }: { icon?: AdminIconName; children: ReactNode; busy?: boolean }) {
  return (
    // Keyed: a server component's fragment passed into a client component travels as a list.
    <>
      {busy ? <AdminIcon key="icon" name="spinner" size={16} /> : icon && <AdminIcon key="icon" name={icon} size={16} />}
      <span key="text">{children}</span>
    </>
  );
}

/** A small label in one of the five tones. */
export function Chip({ tone = 'idle', icon, children, title }: { tone?: Tone; icon?: AdminIconName; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex max-w-full flex-none items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold ${TONE_SOFT[tone]}`}>
      {icon && <AdminIcon name={icon} size={12} />}
      {children}
    </span>
  );
}

/** Status in everyday words; the icon keeps it readable without colour. */
export function StatusChip({ status, t, note }: { status: ReviewStatus; t: AdminDict; note?: string }) {
  return (
    <Chip tone={STATUS_TONE[status]} icon={STATUS_ICON[status]}>
      {t.status[status]}
      {note && <span className="font-medium opacity-80">· {note}</span>}
    </Chip>
  );
}

/** An icon on a soft square: what kind of thing a row or a card is about. */
export function IconTile({ icon, tone = 'idle', size = 'md' }: { icon: AdminIconName; tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-12 rounded-[14px]' : size === 'md' ? 'size-10 rounded-[12px]' : 'size-8 rounded-[10px]';
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center ${box} ${TONE_SOFT[tone]}`}>
      <AdminIcon name={icon} size={size === 'lg' ? 22 : size === 'md' ? 18 : 15} />
    </span>
  );
}

/** An institution's short name on a navy tile. Letters only: official logos are not ours to show. */
export function Monogram({ shortName, name, size = 'md' }: { shortName: string | null; name: string; size?: 'md' | 'lg' }) {
  const letters = shortName ?? name.split(/\s+/).map((w) => w[0]).join('').slice(0, 4).toUpperCase();
  const text = letters.length > 5 ? 'text-[10px]' : letters.length > 3 ? 'text-[12px]' : 'text-[14px]';
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden bg-navy font-bold tracking-tight text-yellow ${size === 'lg' ? 'size-14 rounded-[16px]' : 'size-11 rounded-[12px]'} ${text}`}>
      {letters.slice(0, 7)}
    </span>
  );
}

/** The way back: each level above this page, ending at the page itself (not a link). */
export function Breadcrumbs({ crumbs, current }: { crumbs: Crumb[]; current?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 overflow-hidden text-[13px] text-muted">
        {crumbs.map((c, i) => (
          // On a phone only the level just above is kept, as the way back.
          <li key={c.href} className={`min-w-0 items-center gap-1.5 ${i === crumbs.length - 1 ? 'flex' : 'hidden sm:flex'}`}>
            <Link href={c.href} className={`inline-flex min-w-0 items-center gap-1 rounded-sm hover:text-navy hover:underline ${focusRing}`}>
              {i === crumbs.length - 1 && <AdminIcon name="arrowLeft" size={14} className="sm:hidden" />}
              <span className="truncate">{c.label}</span>
            </Link>
            {(current || i < crumbs.length - 1) && <AdminIcon name="chevronRight" size={12} className="hidden shrink-0 text-muted/70 sm:block" />}
          </li>
        ))}
        {current && (
          <li aria-current="page" className="hidden min-w-0 flex-none text-navy sm:block">
            {current}
          </li>
        )}
      </ol>
    </nav>
  );
}

/** Every admin page's header: the way back, what it is (with its mark), one quiet line, and its actions on the right. */
export function AdminHeading({
  title,
  intro,
  actions,
  crumbs = [],
  current,
  lead,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
  /** The breadcrumb's last item, when it should be shorter than the title. */
  current?: string;
  /** A monogram or icon tile in front of the title. */
  lead?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} current={current} />}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          {lead}
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-[22px] font-bold leading-tight tracking-[-0.01em] [text-wrap:balance] lg:text-[26px]">{title}</h1>
            {intro && <div className="text-sm text-muted">{intro}</div>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** A white surface. With a title it gets a header row; `action` sits at its right. */
export function Card({ children, className = '', title, icon, action, flush = false }: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  icon?: AdminIconName;
  action?: ReactNode;
  /** No padding around the content (lists and tables that reach the edges). */
  flush?: boolean;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-[14px] border border-line bg-white ${flush ? '' : 'gap-4 p-4 sm:p-5'} ${className}`}>
      {title && (
        <div className={`flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2 ${flush ? 'px-4 pb-2 pt-4 sm:px-5' : ''}`}>
          <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold">
            {icon && <AdminIcon name={icon} size={17} className="text-muted" />}
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A link styled as a button: `primary` is the page's one filled action. */
export function ButtonLink({ href, children, primary, icon, size }: { href: string; children: ReactNode; primary?: boolean; icon?: AdminIconName; size?: 'md' | 'sm' }) {
  return (
    <Link href={href} className={buttonClass(primary ? 'primary' : 'secondary', size)}>
      <IconText icon={icon}>{children}</IconText>
    </Link>
  );
}

/** A quiet link to the rest of something ("View all"). */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-1 rounded-sm text-[13px] font-semibold text-info hover:underline ${focusRing}`}>
      {children}
      <AdminIcon name="chevronRight" size={13} />
    </Link>
  );
}

export interface TabItem {
  href: string;
  label: string;
  icon?: AdminIconName;
  current: boolean;
  count?: number;
  /** A count that asks for something stands out. */
  alert?: boolean;
}

/** Tabs as links (each tab has its own address), with an icon and an optional count. Scrolls sideways on a phone. */
export function AdminTabs({ items, label }: { items: TabItem[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex gap-1">
        {items.map((tab) => (
          <li key={tab.href} className="flex-none">
            <Link
              href={tab.href}
              aria-current={tab.current ? 'page' : undefined}
              className={`-mb-px inline-flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors duration-150 ${focusRing} ${
                tab.current ? 'border-navy text-navy' : 'border-transparent text-muted hover:text-navy'
              }`}
            >
              {tab.icon && <AdminIcon name={tab.icon} size={16} className="hidden sm:block" />}
              {tab.label}
              {tab.count !== undefined && <Count n={tab.count} alert={tab.alert} />}
            </Link>
          </li>
        ))}
      </ul>
      <ScrollToCurrent current={items.find((x) => x.current)?.href} />
    </nav>
  );
}

/** A count beside a label: yellow when it asks for something, grey otherwise. */
export function Count({ n, alert = false }: { n: number; alert?: boolean }) {
  return <span className={`min-w-5 rounded-full px-1.5 text-center text-[12px] font-semibold leading-5 tabular-nums ${alert && n > 0 ? 'bg-yellow text-navy' : 'bg-idle-soft text-idle-ink'}`}>{n}</span>;
}

/** Filters as pills with counts (each is an address): the choices are visible without opening a list. */
export function FilterPills({ items, label }: { items: Array<{ href: string; label: string; count?: number; current: boolean; tone?: Tone }>; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex gap-1.5">
        {items.map((x) => (
          <li key={x.href} className="flex-none">
            <Link
              href={x.href}
              aria-current={x.current ? 'true' : undefined}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors duration-150 ${focusRing} ${
                x.current ? 'border-navy bg-navy text-white' : 'border-line bg-white text-navy hover:border-navy/30'
              }`}
            >
              {x.tone && <span aria-hidden className={`size-2 rounded-full ${TONE_MARK[x.tone]}`} />}
              {x.label}
              {x.count !== undefined && <span className={`tabular-nums ${x.current ? 'text-white/70' : 'text-muted'}`}>{x.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <ScrollToCurrent current={items.find((x) => x.current)?.href} />
    </nav>
  );
}

/** Nothing here: a mark, one sentence, and the next thing to do when there is one. `done` is the good kind of empty. */
export function EmptyState({ text, action, icon, done = false }: { icon?: AdminIconName; text: string; action?: ReactNode; done?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-[#cfd6e2] bg-white px-6 py-10 text-center">
      <IconTile icon={icon ?? (done ? 'check' : 'inbox')} tone={done ? 'ok' : 'idle'} size="lg" />
      <p className="max-w-[44ch] text-sm font-medium text-navy">{text}</p>
      {action}
    </div>
  );
}

const CALLOUT_ICON: Record<Tone, AdminIconName> = { ok: 'checkCircle', info: 'info', warn: 'alert', bad: 'alert', idle: 'info' };

/** A message inside the page (not a toast): one tone, one icon, one sentence, at most one action. */
export function Callout({ tone = 'info', icon, children, action, role }: { tone?: Tone; icon?: AdminIconName; children: ReactNode; action?: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <div role={role} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] px-4 py-3 text-sm ${TONE_SOFT[tone]}`}>
      <AdminIcon name={icon ?? CALLOUT_ICON[tone]} size={18} className="self-start sm:self-center" />
      <div className="min-w-0 flex-1 basis-[200px]">{children}</div>
      {action}
    </div>
  );
}

/** Longer explanations stay one press away instead of filling the page. */
export function Explain({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group text-[13px] text-muted">
      <summary className={`inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm font-semibold hover:text-navy ${focusRing} [&::-webkit-details-marker]:hidden`}>
        <AdminIcon name="help" size={15} />
        {label}
      </summary>
      <div className="mt-2 max-w-[70ch] rounded-[12px] bg-idle-soft px-4 py-3 leading-relaxed text-idle-ink">{children}</div>
    </details>
  );
}

export function LoadError({ text }: { text: string }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[14px] border border-line bg-white px-6 py-10 text-center">
      <IconTile icon="alert" tone="bad" size="lg" />
      <p className="max-w-[50ch] text-sm font-medium">{text}</p>
      <RetryButton />
    </div>
  );
}

/**
 * The line under a list: "1–20 of 48" on the left; rows per page, previous, nearby pages and next on the right.
 * Arrows with nowhere to go are dimmed. `href(page)` and `sizeHref(size)` keep the list's filters and sort.
 */
/** A step in a list: a link when the list lives in the address, a button when it lives on the page. */
const JUMP_PAGE = 987654321;
const JUMP_MARKER = '__page__';

function PageStep({ to, ...rest }: { to: string | (() => void); className: string; children: ReactNode; 'aria-label'?: string; 'aria-current'?: 'page' | 'true' }) {
  return typeof to === 'string' ? <Link href={to} {...rest} /> : <button type="button" onClick={to} {...rest} />;
}

/**
 * A list's pages, under the list: the count on the left, "Previous 1 2 … 4 Next" in the middle, and on the right how
 * many rows a page shows and, for a long list, "go to page". `href` gives each page's address, or a callback for a
 * list that pages in the browser.
 */
export function Pagination({
  page,
  pageSize,
  total,
  href,
  sizeHref,
  sizes = [10, 20, 50],
  unit,
  compact = false,
  t,
}: {
  page: number;
  pageSize: number;
  total: number;
  href: (page: number) => string | (() => void);
  sizeHref?: (size: number) => string | (() => void);
  sizes?: readonly number[];
  /** What the list counts, after the number ("program"). */
  unit?: string;
  /** For a narrow column: the count above, arrows and numbers below, nothing else. */
  compact?: boolean;
  t: AdminDict['pagination'];
}) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  // A long list also takes a page number, when its pages are addresses.
  const target = pages > 5 ? href(JUMP_PAGE) : null;
  const jump = typeof target === 'string' ? target.replace(String(JUMP_PAGE), JUMP_MARKER) : null;
  const sizeLinks = sizeHref && total > sizes[0]! ? sizes.map((size) => ({ size, to: sizeHref(size) })) : [];
  const cell = 'inline-flex h-9 min-w-9 items-center justify-center rounded-[10px] px-2 text-[13px] tabular-nums';
  const step = (target: number | null, dir: 'previous' | 'next') => {
    const icon = <AdminIcon name={dir === 'previous' ? 'arrowLeft' : 'arrowRight'} size={15} />;
    const label = <span className={compact ? 'sr-only' : 'max-sm:sr-only'}>{dir === 'previous' ? t.previousShort : t.nextShort}</span>;
    const body = dir === 'previous' ? [icon, label] : [label, icon];
    const look = 'inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold';
    return target === null ? (
      <span aria-disabled="true" className={`${look} cursor-not-allowed border-line text-muted/50`}>
        {body[0]}
        {body[1]}
      </span>
    ) : (
      <PageStep to={href(target)} aria-label={dir === 'previous' ? t.previous : t.next} className={`${look} border-line bg-white text-navy hover:border-navy/30 hover:bg-navy/[0.03] ${focusRing}`}>
        {body[0]}
        {body[1]}
      </PageStep>
    );
  };
  return (
    <nav aria-label={t.label} className={compact ? 'flex flex-col gap-2 px-1' : 'flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-1 lg:grid lg:grid-cols-[auto_1fr_auto]'}>
      <p className="text-[13px] tabular-nums text-muted">
        {format(t.range, { from, to, total })}
        {unit ? ` ${unit}` : ''}
      </p>
      {pages > 1 ? (
        <div className={`flex items-center gap-1 ${compact ? 'w-full justify-between' : 'max-sm:w-full max-sm:justify-between lg:justify-center'}`}>
          {step(page > 1 ? page - 1 : null, 'previous')}
          <span className="flex items-center gap-0.5 px-1">
            {shown.map((p, i) => (
              <span key={p} className="flex items-center gap-0.5">
                {i > 0 && p - shown[i - 1]! > 1 && <span className="px-1 text-muted">…</span>}
                <PageStep
                  to={href(p)}
                  aria-label={format(t.page, { page: p })}
                  aria-current={p === page ? 'page' : undefined}
                  className={`${cell} ${focusRing} ${p === page ? 'bg-navy/[0.08] font-bold text-navy' : 'text-muted hover:bg-navy/[0.05] hover:text-navy'}`}
                >
                  {p}
                </PageStep>
              </span>
            ))}
          </span>
          {step(page < pages ? page + 1 : null, 'next')}
        </div>
      ) : (
        !compact && <span className="max-lg:hidden" />
      )}
      {!compact && (
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 max-sm:hidden lg:flex-nowrap">
        {sizeLinks.length > 0 &&
          (sizeLinks.every((x) => typeof x.to === 'string') ? (
            <span className="flex items-center">
              <FilterSelect label={t.perPage} value={String(pageSize)} small options={sizeLinks.map((x) => ({ value: String(x.size), label: format(t.perPageOption, { n: x.size }), href: x.to as string }))} />
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[13px]">
              <span className="mr-1 text-muted">{t.perPage}</span>
              {sizeLinks.map((x) => (
                <PageStep key={x.size} to={x.to} aria-current={x.size === pageSize ? 'true' : undefined} className={`${cell} ${focusRing} ${x.size === pageSize ? 'bg-navy/[0.08] font-semibold text-navy' : 'text-muted hover:text-navy'}`}>
                  {x.size}
                </PageStep>
              ))}
            </span>
          ))}
        {jump && <PageJump template={jump} marker={JUMP_MARKER} page={page} pages={pages} label={t.jump} go={t.go} />}
      </div>
      )}
    </nav>
  );
}

/**
 * Class names shared by every admin list. Rows are a grid on a wide screen and a small card on a phone, so nothing
 * scrolls sideways; the whole row opens through its `RowLink`.
 */
export const listStyle = {
  shell: 'overflow-hidden rounded-[14px] border border-line bg-white',
  head: 'hidden border-b border-line bg-[#fafbfd] px-4 text-[12px] font-medium text-muted lg:grid lg:h-10 lg:items-center lg:gap-4',
  row: 'group/row relative flex flex-col gap-2.5 border-t border-[#edf0f5] px-4 py-3.5 transition-colors duration-150 first:border-t-0 hover:bg-[#f7f9fd] has-[a:focus-visible]:bg-[#f7f9fd] motion-reduce:transition-none lg:grid lg:items-center lg:gap-4 lg:py-3',
  sub: 'truncate text-[13px] text-muted',
};

/** The row's name, as the link that opens it; the whole row is clickable through it. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-navy underline-offset-2 after:absolute after:inset-0 after:content-[''] group-hover/row:underline focus-visible:outline-none focus-visible:after:rounded-[14px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-info/50">
      {children}
    </Link>
  );
}

/** A column heading that sorts the list; pressing it again flips the order. Only the sorted column shows its arrow. */
export function SortLink({ label, active, direction, href, right = false }: { label: string; active: boolean; direction: 'asc' | 'desc'; href: string; right?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`group inline-flex items-center gap-1 rounded-sm hover:text-navy ${focusRing} ${right ? 'justify-self-end' : 'justify-self-start'} ${active ? 'font-semibold text-navy' : ''}`}
    >
      {label}
      <AdminIcon
        name={active && direction === 'desc' ? 'chevronDown' : 'chevronUp'}
        size={12}
        className={active ? '' : 'opacity-0 transition-opacity duration-150 group-hover:opacity-50 group-focus-visible:opacity-50'}
      />
    </Link>
  );
}

/** Who did something, from the reader's side: "you", "another admin" or "seed data". */
export function who(adminId: string | null, me: string, t: AdminDict): string {
  if (!adminId) return t.seedData;
  return adminId === me ? t.you : t.anotherAdmin;
}

/** "3 days ago" style time, for how long something has waited. */
export function timeAgo(date: Date, now: number, t: AdminDict): string {
  const minutes = Math.max(0, Math.round((now - date.getTime()) / 60_000));
  if (minutes < 1) return t.time.justNow;
  if (minutes < 60) return format(t.time.minutes, { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return format(t.time.hours, { n: hours });
  return format(t.time.days, { n: Math.round(hours / 24) });
}

/**
 * A list's search: one field that searches on Enter, keeping the list's other settings (`keep`) as hidden fields.
 * Filters and other controls go in `children`, on the same row. `many`: several filters, which wrap under a search that
 * keeps its width, two to a row on a phone.
 */
export function ListToolbar({ action, query, placeholder, keep = [], many = false, children }: { action: string; query: string; placeholder: string; keep?: Array<[string, string]>; many?: boolean; children?: ReactNode }) {
  return (
    <div className={`flex flex-col gap-2 sm:flex-row sm:items-center ${many ? 'sm:flex-wrap' : ''}`}>
      <form action={action} role="search" className={`min-w-0 flex-1 sm:max-w-[420px] ${many ? 'sm:min-w-[300px]' : ''}`}>
        {keep.map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label className="flex h-11 items-center gap-2.5 rounded-[10px] border border-line bg-white px-3.5 text-muted transition-colors focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15 lg:h-10">
          <AdminIcon name="search" size={16} />
          <span className="sr-only">{placeholder}</span>
          <input type="search" name="q" defaultValue={query} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-navy outline-none placeholder:text-muted" />
        </label>
        <button type="submit" className="sr-only">
          {placeholder}
        </button>
      </form>
      {children && <div className={many ? 'grid grid-cols-2 items-center gap-2 *:min-w-0 [&_select]:w-full sm:flex sm:flex-wrap sm:[&_select]:w-auto' : 'flex flex-wrap items-center gap-2'}>{children}</div>}
    </div>
  );
}
