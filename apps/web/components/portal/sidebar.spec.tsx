import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '../../dictionaries/ms.json';

const nav = vi.hoisted(() => ({ pathname: '/ms/teroka' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname, useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/auth/actions', () => ({ signOut: vi.fn() }));
const { Sidebar } = await import('./sidebar');
const { studentNav } = await import('./student-nav');

// Node's own localStorage hides jsdom's in this test environment, so use a small in-memory one.
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  clear: () => store.clear(),
});

const props = {
  locale: 'ms' as const,
  ...studentNav('ms', ms.nav),
  homeHref: '/ms/teroka',
  labels: { toggleSidebar: ms.nav.toggleSidebar, signOut: ms.auth.signOut, signedInAs: ms.auth.signedInAs, viewProfile: ms.auth.viewProfile },
  logoutConfirm: ms.auth.logoutConfirm,
  language: ms.language,
};

describe('Sidebar', () => {
  beforeEach(() => localStorage.clear());

  it('marks the current page', () => {
    render(<Sidebar {...props} account={null} />);
    expect(screen.getByRole('link', { name: 'Cari program' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps Saved programmes marked while comparing, which has no item of its own', () => {
    nav.pathname = '/ms/banding';
    render(<Sidebar {...props} account={null} />);
    nav.pathname = '/ms/teroka';
    expect(screen.getByRole('link', { name: 'Program disimpan' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Banding program' })).not.toBeInTheDocument();
  });

  it('combines Settings and profile into one account card, with a separate log out button', () => {
    render(<Sidebar {...props} account={{ name: 'Aina', email: 'aina@contoh.com', avatarUrl: null, href: '/ms/tetapan' }} />);
    const profileLink = screen.getByRole('link', { name: /Aina/ });
    expect(profileLink).toHaveAttribute('href', '/ms/tetapan');
    expect(profileLink).toHaveTextContent(ms.auth.viewProfile);
    expect(screen.queryByRole('link', { name: ms.nav.settings })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log keluar' })).toBeInTheDocument();
  });

  it('opens as a menu on phones and closes with Escape', async () => {
    render(<Sidebar {...props} account={null} />);
    const menu = screen.getAllByRole('button', { name: ms.nav.toggleSidebar })[0]!;
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('remembers the desktop "icons only" choice', async () => {
    const { unmount } = render(<Sidebar {...props} account={null} />);
    const toggle = screen.getAllByRole('button', { name: ms.nav.toggleSidebar })[1]!;
    await userEvent.click(toggle);
    expect(localStorage.getItem('edulaunch.sidebar.collapsed')).toBe('1');
    unmount();

    render(<Sidebar {...props} account={null} />);
    expect(screen.getAllByRole('button', { name: ms.nav.toggleSidebar })[1]).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('studentNav', () => {
  const hrefs = (level?: string) => studentNav('ms', ms.nav, level).groups.flatMap((g) => g.items.map((i) => i.href));

  it('leaves out Merit Lab before Form 4, when there are no SPM subjects to work merit from', () => {
    expect(hrefs('form1_3')).not.toContain('/ms/merit-lab');
  });

  it('keeps Merit Lab from Form 4 on, and when the level is not known', () => {
    expect(hrefs('form4_5')).toContain('/ms/merit-lab');
    expect(hrefs('after_spm')).toContain('/ms/merit-lab');
    expect(hrefs()).toContain('/ms/merit-lab');
  });
});
