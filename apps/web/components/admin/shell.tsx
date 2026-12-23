'use client';

import { ToastHost } from './toast';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { LogoutButton } from '@/components/auth/logout-button';
import { LanguageSwitch } from '@/components/portal/language-switch';
import { Icon } from '@/components/ui/icon';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { AdminIcon, type AdminIconName } from './icons';
import { QuickFind, type FindPage } from './quick-find';

export interface AdminNavItem {
  href: string;
  label: string;
  icon: AdminIconName;
  /** Other pages that belong to this item. */
  also?: string[];
  badge?: number;
  /** Shown in the phone's bottom bar; the rest go under "More". */
  bar?: boolean;
}

interface ShellProps {
  locale: Locale;
  home: string;
  groups: Array<{ title?: string; items: AdminNavItem[] }>;
  actions: FindPage[];
  account: { name: string | null; email: string; tag?: string };
  t: Pick<Dictionary['admin'], 'nav' | 'find' | 'consoleName'>;
  labels: { toggle: string; signOut: string };
  logoutConfirm: Dictionary['auth']['logoutConfirm'];
  language: Dictionary['language'];
}

// The desktop "icons only" choice, kept in this browser (the same one the student portal's sidebar uses).
const KEY = 'edulaunch.sidebar.collapsed';
const EVENT = 'edulaunch:sidebar';
const readCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
};

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow';

/**
 * The admin panel's frame: a navy sidebar on a wide screen (it can be narrowed to icons), and on a phone a slim top bar
 * with the search and a bar of the most used pages at the thumb. ⌘K opens the quick search anywhere.
 */
export function AdminShell({ locale, home, groups, actions, account, t, labels, logoutConfirm, language }: ShellProps) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [finding, setFinding] = useState(false);
  // The phone's "More" sheet belongs to the page it was opened on, so it closes by itself after navigating.
  const [moreOn, setMoreOn] = useState<string | null>(null);
  const more = moreOn === pathname;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFinding(true);
      }
      if (e.key === 'Escape') setMoreOn(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const items = groups.flatMap((g) => g.items);
  const isActive = (item: AdminNavItem) => [item.href, ...(item.also ?? [])].some((href) => pathname === href || (href !== home && pathname.startsWith(`${href}/`)));
  const hide = collapsed ? 'lg:sr-only' : '';
  const toggle = () => {
    try {
      localStorage.setItem(KEY, collapsed ? '0' : '1');
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };

  const sideLink = (item: AdminNavItem) => {
    const active = isActive(item);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? 'page' : undefined}
          title={collapsed ? item.label : undefined}
          className={`relative flex h-10 items-center gap-3 rounded-[10px] text-sm font-medium transition-colors duration-150 ${ring} ${collapsed ? 'justify-center px-0' : 'px-3'} ${
            active ? 'bg-white/[0.12] text-white' : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          <AdminIcon name={item.icon} size={18} className={active ? 'text-yellow' : ''} />
          <span className={`min-w-0 flex-1 truncate ${hide}`}>{item.label}</span>
          {!!item.badge &&
            (collapsed ? (
              <span className="absolute right-2 top-1.5 size-2 rounded-full bg-yellow">
                <span className="sr-only">{item.badge}</span>
              </span>
            ) : (
              <span className="min-w-5 rounded-full bg-yellow px-1.5 text-center text-[12px] font-bold leading-5 tabular-nums text-navy">{item.badge > 99 ? '99+' : item.badge}</span>
            ))}
        </Link>
      </li>
    );
  };
  const signOutForm = (look: string, withLabel: boolean) => (
    <LogoutButton locale={locale} label={labels.signOut} copy={logoutConfirm} ariaLabel={labels.signOut} title={labels.signOut} className={look}>
      <AdminIcon name="logOut" size={17} />
      {withLabel && labels.signOut}
    </LogoutButton>
  );
  const initial = (account.name ?? account.email).slice(0, 1).toUpperCase();

  return (
    <>
      {/* Wide screens */}
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-5 overflow-y-auto bg-navy py-5 transition-[width] duration-200 motion-reduce:transition-none lg:flex ${collapsed ? 'w-[72px] px-3' : 'w-[240px] px-4'}`}>
        <div className={`flex items-center gap-2 ${collapsed ? 'flex-col' : ''}`}>
          <Link href={home} className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] ${ring}`}>
            <Icon src="/brand/logo.svg" size={34} className="shrink-0 rounded-[10px] ring-1 ring-white/20" />
            <span className={`truncate text-[17px] font-bold text-white ${hide}`}>EduLaunch</span>
          </Link>
          <button type="button" onClick={toggle} aria-label={labels.toggle} aria-expanded={!collapsed} title={labels.toggle} className={`rounded-[8px] p-2 text-white/60 hover:bg-white/10 hover:text-white ${ring}`}>
            <AdminIcon name="panel" size={17} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFinding(true)}
          aria-label={t.find.open}
          title={collapsed ? t.find.open : undefined}
          className={`flex h-10 items-center gap-2.5 rounded-[10px] bg-white/[0.08] text-sm text-white/70 transition-colors hover:bg-white/[0.14] hover:text-white ${ring} ${collapsed ? 'justify-center' : 'px-3'}`}
        >
          <AdminIcon name="search" size={16} />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">{t.find.open}</span>
              <kbd className="rounded-[6px] bg-white/10 px-1.5 py-0.5 font-sans text-[11px] text-white/70">⌘K</kbd>
            </>
          )}
        </button>

        <nav aria-label={t.consoleName} className="flex flex-1 flex-col gap-4">
          {groups.map((g, n) => (
            <div key={g.title ?? n} className="flex flex-col gap-1">
              {g.title && <p className={`px-3 text-[12px] font-medium text-white/45 ${hide}`}>{g.title}</p>}
              <ul className="flex flex-col gap-0.5">{g.items.map(sideLink)}</ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
          {!collapsed && <LanguageSwitch locale={locale} labels={language} className="bg-white/10 [&>a:not([aria-current])]:text-white/60 [&>a:not([aria-current])]:hover:text-white" />}
          <div className={`flex items-center gap-2.5 ${collapsed ? 'flex-col' : ''}`}>
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow text-sm font-bold text-navy">
              {initial}
            </span>
            <div className={`min-w-0 flex-1 ${hide}`}>
              <p className="truncate text-sm font-semibold text-white" title={account.email}>
                {account.name ?? account.email}
              </p>
              {account.tag && <p className="text-[12px] text-yellow">{account.tag}</p>}
            </div>
            {signOutForm(`rounded-[8px] p-2 text-white/60 hover:bg-white/10 hover:text-white ${ring}`, false)}
          </div>
        </div>
      </aside>

      {/* Phones and tablets: search at the top, pages at the thumb */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2.5 bg-navy px-4 text-white lg:hidden">
        <Link href={home} className={`flex flex-1 items-center gap-2.5 rounded-[8px] ${ring}`}>
          <Icon src="/brand/logo.svg" size={30} className="rounded-[8px] ring-1 ring-white/20" />
          <span className="text-[16px] font-bold">EduLaunch</span>
        </Link>
        <button type="button" onClick={() => setFinding(true)} aria-label={t.find.open} className={`flex size-11 items-center justify-center rounded-[10px] hover:bg-white/10 ${ring}`}>
          <AdminIcon name="search" size={20} />
        </button>
      </header>
      <nav aria-label={t.consoleName} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-5">
          {items
            .filter((x) => x.bar)
            .map((item) => {
              const active = isActive(item) && !more;
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? 'page' : undefined} className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy/40 ${active ? 'text-navy' : 'text-muted'}`}>
                    <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? 'bg-yellow' : ''}`}>
                      <AdminIcon name={item.icon} size={20} />
                    </span>
                    {item.label}
                    {!!item.badge && <span className="absolute left-1/2 top-1.5 ml-2 min-w-[18px] rounded-full bg-bad px-1 text-center text-[11px] font-bold leading-[18px] text-white">{item.badge > 99 ? '99+' : item.badge}</span>}
                  </Link>
                </li>
              );
            })}
          <li>
            <button type="button" aria-expanded={more} onClick={() => setMoreOn(more ? null : pathname)} className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy/40 ${more || items.some((x) => !x.bar && isActive(x)) ? 'text-navy' : 'text-muted'}`}>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full ${more || items.some((x) => !x.bar && isActive(x)) ? 'bg-yellow' : ''}`}>
                <AdminIcon name={more ? 'x' : 'menu'} size={20} />
              </span>
              {more ? t.nav.close : t.nav.more}
              {!more && items.some((x) => !x.bar && x.badge) && <span className="absolute left-1/2 top-2 ml-3 size-2.5 rounded-full bg-bad" />}
            </button>
          </li>
        </ul>
      </nav>
      {more && (
        <div className="fixed inset-0 z-[35] flex items-end lg:hidden">
          <div aria-hidden className="absolute inset-0 bg-navy/40" onClick={() => setMoreOn(null)} />
          <div className="pop-open relative flex w-full flex-col gap-3 rounded-t-[20px] bg-white p-4 pb-[calc(80px+env(safe-area-inset-bottom))]">
            <ul className="flex flex-col">
              {items
                .filter((x) => !x.bar)
                .map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={isActive(item) ? 'page' : undefined} className="flex h-12 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium hover:bg-bg aria-[current=page]:bg-bg">
                      <AdminIcon name={item.icon} size={19} className="text-muted" />
                      <span className="flex-1">{item.label}</span>
                      {!!item.badge && <span className="min-w-6 rounded-full bg-yellow px-2 text-center text-[13px] font-bold leading-6">{item.badge}</span>}
                    </Link>
                  </li>
                ))}
            </ul>
            <div className="flex items-center gap-3 border-t border-line pt-3">
              <div className="min-w-0 flex-1 px-3">
                <p className="truncate text-sm font-semibold">{account.name ?? account.email}</p>
                {account.tag && <p className="text-[12px] text-muted">{account.tag}</p>}
              </div>
              <div className="w-28">
                <LanguageSwitch locale={locale} labels={language} className="bg-bg" />
              </div>
            </div>
            {signOutForm('flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium text-bad-ink hover:bg-bad-soft', true)}
          </div>
        </div>
      )}

      <ToastHost />
      {finding && <QuickFind locale={locale} pages={items.map(({ href, label, icon }) => ({ href, label, icon }))} actions={actions} t={t.find} onClose={() => setFinding(false)} />}
    </>
  );
}
