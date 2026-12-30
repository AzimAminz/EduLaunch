'use client';

import { Suspense, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { BreadcrumbNav, type BreadcrumbItem } from '@/components/ui/breadcrumbs';
import type { Dictionary, Locale } from '@/lib/i18n/locale';

type Nav = Dictionary['nav'];
type SettingsSectionKey = keyof Dictionary['settings']['sections'];

const TOP_LEVEL: ReadonlyArray<{ slug: string; key: keyof Nav }> = [
  { slug: 'cadangan', key: 'recommendations' },
  { slug: 'teroka', key: 'explore' },
  { slug: 'simpanan', key: 'saved' },
  { slug: 'merit-lab', key: 'meritLab' },
  { slug: 'roadmap', key: 'roadmap' },
  { slug: 'penilaian-minat', key: 'interest' },
  { slug: 'dokumen', key: 'documents' },
  { slug: 'tanya-ai', key: 'askAi' },
  { slug: 'tetapan', key: 'settings' },
];

const LAST_URL_PREFIX = 'edulaunch.crumb.last:';

function readLastUrl(slug: string, fallback: string): string {
  try {
    const saved = sessionStorage.getItem(`${LAST_URL_PREFIX}${slug}`);
    return saved && saved.startsWith('/') ? saved : fallback;
  } catch {
    return fallback;
  }
}

function saveLastUrl(slug: string, url: string) {
  try {
    sessionStorage.setItem(`${LAST_URL_PREFIX}${slug}`, url);
  } catch {}
}

function isSettingsSection(value: string | null, map: Record<string, string>): value is SettingsSectionKey {
  return value !== null && Object.hasOwn(map, value);
}

function BreadcrumbsInner({ locale, nav, settingsSections }: { locale: Locale; nav: Nav; settingsSections: Record<SettingsSectionKey, string> }) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const base = `/${locale}`;
  const rest = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1).replace(/\/+$/, '') : '';
  const segments = rest ? rest.split('/') : [];
  const first = segments[0] ?? '';
  const query = searchParams.toString();

  // Remember the latest list/tab URL (including filters, search queries, and pagination) per top-level module
  // so clicking a parent breadcrumb returns users to the exact state they left.
  useEffect(() => {
    if (!first || segments.length !== 1 || first === 'utama') return;
    saveLastUrl(first, query ? `${pathname}?${query}` : pathname);
  }, [first, segments.length, pathname, query]);

  if (!rest || rest === 'utama') return null;

  const crumbs: BreadcrumbItem[] = [{ label: nav.home, href: `${base}/utama` }];
  let current: string | undefined;

  const dari = searchParams.get('dari');
  const fromSettingsSection = dari?.startsWith('tetapan:') ? dari.slice('tetapan:'.length) : null;

  if (first === 'tetapan') {
    const active = searchParams.get('bahagian');
    const sectionKey: SettingsSectionKey = isSettingsSection(active, settingsSections) ? active : 'profil';
    crumbs.push({ label: nav.settings, href: `${base}/tetapan` });
    current = settingsSections[sectionKey];
  } else {
    if (isSettingsSection(fromSettingsSection, settingsSections)) {
      crumbs.push({ label: nav.settings, href: `${base}/tetapan` });
      crumbs.push({
        label: settingsSections[fromSettingsSection],
        href: `${base}/tetapan${fromSettingsSection === 'profil' ? '' : `?bahagian=${fromSettingsSection}`}`,
      });
    } else if (dari === 'profil') {
      crumbs.push({ label: nav.crumbProfile, href: `${base}/profil` });
    }

    if (first === 'profil') {
      current = nav.crumbProfile;
    } else if (first === 'banding') {
      // The comparison is opened from the saved programmes, so it leads back to them.
      crumbs.push({ label: nav.saved, href: readLastUrl('simpanan', `${base}/simpanan`) });
      current = nav.compare;
    } else {
      const match = TOP_LEVEL.find((item) => item.slug === first);
      if (!match) return null;
      const label = nav[match.key];
      if (segments.length === 1) {
        current = label;
      } else {
        if (!fromSettingsSection && dari !== 'profil') {
          crumbs.push({ label, href: readLastUrl(match.slug, `${base}/${match.slug}`) });
        }
        if (first === 'teroka') current = nav.crumbProgrammeDetail;
        else if (first === 'dokumen' && segments[1] === 'rekod') current = nav.crumbRecordDetail;
      }
    }
  }

  return <BreadcrumbNav items={crumbs} current={current} />;
}

/**
 * Centralized dynamic breadcrumb navigation for all student portal pages and Settings tabs.
 * Preserves filters, search queries, pagination, and active tabs when navigating back,
 * falls back cleanly on direct loads/refreshes, and stays hidden on Home (/utama).
 */
export function PortalBreadcrumbs(props: { locale: Locale; nav: Nav; settingsSections: Record<SettingsSectionKey, string> }) {
  return (
    <Suspense fallback={null}>
      <BreadcrumbsInner {...props} />
    </Suspense>
  );
}
