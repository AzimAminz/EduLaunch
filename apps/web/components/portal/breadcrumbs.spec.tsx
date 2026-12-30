import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import en from '@/dictionaries/en.json';

const navState = vi.hoisted(() => ({ pathname: '/en/utama', search: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => navState.pathname,
  useSearchParams: () => new URLSearchParams(navState.search),
}));
const { PortalBreadcrumbs } = await import('./breadcrumbs');

const settingsSections = {
  profil: en.settings.sections.profil.title,
  akademik: en.settings.sections.akademik.title,
  'log-masuk': en.settings.sections['log-masuk'].title,
  privasi: en.settings.sections.privasi.title,
};

describe('PortalBreadcrumbs', () => {
  beforeEach(() => sessionStorage.clear());

  it('stays hidden on the home page', () => {
    navState.pathname = '/en/utama';
    navState.search = '';
    const { container } = render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows Home › current page on top-level portal routes', () => {
    navState.pathname = '/en/simpanan';
    navState.search = '';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/en/utama');
    expect(screen.getByText('Saved programmes')).toHaveAttribute('aria-current', 'page');
  });

  it('maps Settings tabs dynamically', () => {
    navState.pathname = '/en/tetapan';
    navState.search = 'bahagian=akademik';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/en/tetapan');
    expect(screen.getByText('Academic profile')).toHaveAttribute('aria-current', 'page');
  });

  it('maps pages opened from any Settings tab automatically', () => {
    navState.pathname = '/en/dokumen';
    navState.search = 'dari=tetapan:akademik';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/en/utama');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/en/tetapan');
    expect(screen.getByRole('link', { name: 'Academic profile' })).toHaveAttribute('href', '/en/tetapan?bahagian=akademik');
    expect(screen.getByText('Exam results')).toHaveAttribute('aria-current', 'page');
  });

  it('maps nested detail routes back to their parent section', () => {
    navState.pathname = '/en/teroka/abc-123';
    navState.search = '';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Find programmes' })).toHaveAttribute('href', '/en/teroka');
    expect(screen.getByText('Programme details')).toHaveAttribute('aria-current', 'page');
  });

  it('leads from the comparison back to the saved programmes', () => {
    navState.pathname = '/en/banding';
    navState.search = 'p=a,b';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Saved programmes' })).toHaveAttribute('href', '/en/simpanan');
    expect(screen.getByText('Compare programmes')).toHaveAttribute('aria-current', 'page');
  });

  it('maps academic document record routes', () => {
    navState.pathname = '/en/dokumen/rekod/rec-1';
    navState.search = '';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Exam results' })).toHaveAttribute('href', '/en/dokumen');
    expect(screen.getByText('Saved record')).toHaveAttribute('aria-current', 'page');
  });

  it('remembers filters and pagination when navigating back via parent breadcrumb', () => {
    navState.pathname = '/en/teroka';
    navState.search = 'q=komputer&page=2';
    const { unmount } = render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    unmount();

    navState.pathname = '/en/teroka/prog-99';
    navState.search = '';
    render(<PortalBreadcrumbs locale="en" nav={en.nav} settingsSections={settingsSections} />);
    expect(screen.getByRole('link', { name: 'Find programmes' })).toHaveAttribute('href', '/en/teroka?q=komputer&page=2');
    expect(screen.getByText('Programme details')).toHaveAttribute('aria-current', 'page');
  });
});
