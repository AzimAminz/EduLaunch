'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { LogoutButton } from '@/components/auth/logout-button';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { LanguageSwitch } from './language-switch';
import { Icon } from '@/components/ui/icon';

export interface NavLink {
  href: string;
  label: string;
  icon: string;
  /** Other pages that belong to this item. */
  also?: string[];
}

export interface NavGroup {
  title?: string;
  items: NavLink[];
}

export interface SidebarAccount {
  name: string | null;
  email: string;
  avatarUrl?: string | null;
  /** The account page (Personal Profile tab in Settings). */
  href: string;
  /** A short tag under the name, such as "Super admin". */
  tag?: string;
}

interface SidebarProps {
  locale: Locale;
  groups: NavGroup[];
  /** Where the logo leads. */
  homeHref: string;
  labels: { toggleSidebar: string; signOut: string; signedInAs: string; viewProfile: string };
  logoutConfirm: Dictionary['auth']['logoutConfirm'];
  language: Dictionary['language'];
  account: SidebarAccount | null;
}

// The desktop "icons only" choice, kept in this browser (and shared between open tabs).
const COLLAPSED_KEY = 'edulaunch.sidebar.collapsed';
const COLLAPSED_EVENT = 'edulaunch:sidebar';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false; // Storage blocked (private mode): start expanded.
  }
}

function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0');
  } catch {}
  window.dispatchEvent(new Event(COLLAPSED_EVENT));
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(COLLAPSED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(COLLAPSED_EVENT, onChange);
  };
}

const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow';

/** An icon from /public/icons in the text colour around it: the files are drawn in navy, which cannot be seen on navy. */
function NavIcon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const mask = `url(/icons/${name}.svg) center / contain no-repeat`;
  return <span aria-hidden className={`shrink-0 bg-current ${className}`} style={{ width: size, height: size, mask, WebkitMask: mask }} />;
}

/**
 * Navy like the admin console's sidebar, so both sides of EduLaunch look the same.
 * Desktop (1024px and wider): a fixed column that can be narrowed to icons only; the choice is remembered.
 * Phones and tablets: a top bar with a menu button that slides the same sidebar in over the page.
 */
export function Sidebar({ locale, groups, homeHref, labels, logoutConfirm, language, account }: SidebarProps) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  // The phone menu belongs to the page it was opened on, so it closes by itself after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenOn(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const toggleCollapsed = () => writeCollapsed(!collapsed);

  // Icons only on desktop when collapsed; the phone menu always shows labels.
  const narrow = collapsed && !open;

  const link = (item: NavLink) => {
    const { href } = item;
    // The admin home is a prefix of every admin page, so it is active only on itself.
    const active = [href, ...(item.also ?? [])].some((h) => pathname === h || (h !== homeHref && pathname.startsWith(`${h}/`)));
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        title={narrow ? item.label : undefined}
        className={`flex w-full items-center gap-3 rounded-[10px] py-[7px] text-[15px] font-medium leading-[1.4] transition-colors duration-150 ${RING} ${narrow ? 'lg:justify-center lg:px-0' : ''} pl-3 pr-2.5 ${active ? 'bg-white/[0.12] text-white' : 'text-white/70 hover:bg-white/[0.06] hover:text-white'}`}
      >
        <NavIcon name={item.icon} className={active ? 'text-yellow' : ''} />
        <span className={`min-w-0 flex-1 ${narrow ? 'lg:sr-only' : ''}`}>{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* Phone and tablet top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-navy px-4 py-3 text-white lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="portal-sidebar" aria-label={labels.toggleSidebar} className={`rounded-[10px] p-2 text-white/70 hover:bg-white/10 hover:text-white ${RING}`}>
          <NavIcon name="panel" className="block" />
        </button>
        <Link href={homeHref} className={`flex items-center gap-2 rounded-[10px] ${RING}`}>
          <Icon src="/brand/logo.svg" size={28} className="rounded-[8px] ring-1 ring-white/20" />
          <span className="text-lg font-bold">EduLaunch</span>
        </Link>
      </header>

      {open && <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-navy/40 lg:hidden" />}

      <nav
        id="portal-sidebar"
        aria-label="EduLaunch"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[272px] shrink-0 flex-col gap-1 overflow-y-auto bg-navy px-4 py-5 transition-transform lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 lg:transition-[width] ${open ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'lg:w-[76px] lg:px-3' : ''}`}
      >
        <div className={`flex items-center gap-2 pb-3 ${narrow ? 'lg:flex-col' : ''}`}>
          <Link href={homeHref} className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] ${RING}`}>
            <Icon src="/brand/logo.svg" size={36} className="shrink-0 rounded-[10px] ring-1 ring-white/20" />
            <span className={`text-xl font-bold leading-[1.4] text-white ${narrow ? 'lg:sr-only' : ''}`}>EduLaunch</span>
          </Link>
          <button
            type="button"
            onClick={() => (open ? setOpen(false) : toggleCollapsed())}
            aria-label={labels.toggleSidebar}
            aria-expanded={open || !collapsed}
            title={labels.toggleSidebar}
            className={`rounded-[10px] p-2 text-white/70 hover:bg-white/10 hover:text-white ${RING}`}
          >
            <NavIcon name="panel" size={18} className="block" />
          </button>
        </div>
        {groups.map((group, i) => (
          <div key={group.title ?? i} className="flex flex-col gap-1">
            {group.title && <p className={`pl-3 pb-0.5 pt-2.5 text-xs font-medium leading-[1.4] text-white/60 ${narrow ? 'lg:sr-only' : ''}`}>{group.title}</p>}
            {group.items.map(link)}
          </div>
        ))}
        <div className="min-h-4 flex-1" />
        {account && (
          <div className={`mt-2 flex flex-col gap-2 border-t border-white/10 pt-3 ${narrow ? 'lg:items-center' : ''}`}>
            <Link
              href={account.href}
              title={narrow ? `${account.name ?? account.email} · ${labels.viewProfile}` : account.email}
              aria-current={pathname === account.href || pathname.startsWith(`${account.href}/`) ? 'page' : undefined}
              className={`group flex w-full cursor-pointer items-center gap-3 rounded-[10px] p-2 transition-colors hover:bg-white/[0.06] ${RING} ${narrow ? 'lg:justify-center lg:p-1.5' : ''} ${pathname === account.href || pathname.startsWith(`${account.href}/`) ? 'bg-white/[0.12]' : ''}`}
            >
              {account.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={account.avatarUrl} alt="" width={36} height={36} className="size-9 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow text-xs font-bold text-navy">
                  {(account.name ?? account.email).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')}
                </span>
              )}
              <span className={`min-w-0 flex-1 ${narrow ? 'lg:sr-only' : ''}`}>
                <span className="block truncate text-sm font-semibold leading-tight text-white">{account.name ?? account.email}</span>
                <span className="block truncate text-xs text-white/60">{labels.viewProfile}</span>
                {account.tag && <span className="mt-1 inline-flex rounded-full bg-yellow px-2 py-0.5 text-[11px] font-semibold text-navy">{account.tag}</span>}
              </span>
              <svg
                aria-hidden
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`shrink-0 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-white ${narrow ? 'lg:hidden' : ''}`}
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </Link>
            <LogoutButton
              locale={locale}
              label={labels.signOut}
              copy={logoutConfirm}
              title={narrow ? labels.signOut : undefined}
              className={`flex w-full items-center gap-3 rounded-[10px] py-[7px] pl-3 pr-2.5 text-[15px] font-medium text-white/70 hover:bg-white/[0.06] hover:text-white ${RING} ${narrow ? 'lg:justify-center lg:px-0' : ''}`}
            >
              <NavIcon name="log-out" />
              <span className={narrow ? 'lg:sr-only' : ''}>{labels.signOut}</span>
            </LogoutButton>
          </div>
        )}
        <div className={narrow ? 'lg:hidden' : ''}>
          <LanguageSwitch locale={locale} labels={language} className="mt-2 bg-white/10 [&>a:not([aria-current])]:text-white/70 [&>a:not([aria-current])]:hover:text-white" />
        </div>
      </nav>
    </>
  );
}
