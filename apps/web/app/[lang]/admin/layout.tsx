import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AdminShell, type AdminNavItem } from '@/components/admin/shell';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { requireRole } from '@/lib/supabase/server';

/** Admin panel frame: the navy sidebar (a bottom bar on a phone), the quick search, and the page beside it. */
export default async function AdminLayout({ children, params }: LayoutProps<'/[lang]/admin'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[10px] focus:bg-yellow focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-navy">
        {dict.nav.skipToContent}
      </a>
      {/* The account (cookies) and the counts are request-time data. */}
      <Suspense fallback={<div aria-hidden className="h-14 bg-navy lg:h-dvh lg:w-[240px] lg:shrink-0" />}>
        <Frame locale={lang} dict={dict} />
      </Suspense>
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-28 pt-5 focus:outline-none sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-5">{children}</div>
      </main>
    </div>
  );
}

async function Frame({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const account = await requireRole(locale, 'admin');
  const t = dict.admin;
  const base = `/${locale}/admin`;
  const groups: Array<{ title?: string; items: AdminNavItem[] }> = [
    {
      title: t.nav.groupWork,
      items: [
        { href: base, label: t.nav.home, icon: 'home', bar: true },
        { href: `${base}/statistik`, label: t.nav.insights, icon: 'users' },
        { href: `${base}/pengumuman-keputusan`, label: t.nav.resultReleases, icon: 'bell' },
      ],
    },
    {
      title: t.nav.groupProgramme,
      items: [
        { href: `${base}/institusi`, label: t.nav.institutions, icon: 'building', bar: true },
        // A requirement belongs to its programme.
        { href: `${base}/program`, also: [`${base}/syarat`], label: t.nav.programmes, icon: 'programme', bar: true },
        { href: `${base}/draf-kerjaya`, label: t.nav.careerDrafts, icon: 'briefcase' },
        { href: `${base}/kursus-kemahiran`, label: t.nav.skills, icon: 'tag' },
      ],
    },
  ];
  return (
    <AdminShell
      locale={locale}
      home={base}
      groups={groups}
      actions={[
        { href: `${base}/program/baharu`, label: t.programmes.add, icon: 'plus' },
        { href: `${base}/institusi?tambah=1`, label: t.find.addInstitution, icon: 'plus' },
        { href: `${base}/pengumuman-keputusan?tambah=1`, label: t.find.addNotice, icon: 'plus' },
        { href: `${base}/draf-kerjaya`, label: t.nav.careerDrafts, icon: 'briefcase' },
      ]}
      account={{ name: account.name, email: account.email, tag: t.superAdmin.tag }}
      t={{ nav: t.nav, find: t.find, consoleName: t.consoleName }}
      labels={{ toggle: dict.nav.toggleSidebar, signOut: dict.auth.signOut }}
      logoutConfirm={dict.auth.logoutConfirm}
      language={dict.language}
    />
  );
}
