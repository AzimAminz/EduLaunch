import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AdminShell, type AdminNavItem } from '@/components/admin/shell';
import { getTasks } from '@/lib/admin/api';
import { groupTasks } from '@/lib/admin/task-groups';
import { listContactMessages, ticketQueue } from '@/lib/engagement/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/** Admin panel frame: the navy sidebar (a bottom bar on a phone), the quick search, and the page beside it. */
export default async function AdminLayout({ children, params }: LayoutProps<'/[lang]/admin'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* The account (cookies) and the counts are request-time data. */}
      <Suspense fallback={<div aria-hidden className="h-14 bg-navy lg:h-dvh lg:w-[240px] lg:shrink-0" />}>
        <Frame locale={lang} dict={dict} />
      </Suspense>
      <main className="min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-5">{children}</div>
      </main>
    </div>
  );
}

/** A count for a badge; nothing when it cannot be read, so the menu always shows. */
const count = (read: (token: string) => Promise<number>) => async (token: string | null) => (token ? read(token).catch(() => 0) : 0);
/** What waits for this admin: to review, and sent back to fix. */
const reviews = count(async (token) => {
  const tasks = await getTasks(token);
  return groupTasks([...tasks.toReview, ...tasks.returned]).length;
});
const questions = count(async (token) => (await ticketQueue(token)).length);
const messages = count(async (token) => (await listContactMessages(token)).open.length);

async function Frame({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const account = await requireRole(locale, 'admin');
  const token = await getAccessToken();
  const t = dict.admin;
  const [waiting, asked, written] = await Promise.all([reviews(token), questions(token), messages(token)]);
  const base = `/${locale}/admin`;
  const groups: Array<{ title?: string; items: AdminNavItem[] }> = [
    {
      title: t.nav.groupWork,
      items: [
        { href: base, label: t.nav.home, icon: 'home', bar: true },
        { href: `${base}/tugasan`, label: t.nav.tasks, icon: 'inbox', badge: waiting, bar: true },
        { href: `${base}/sokongan`, label: t.nav.support, icon: 'message', badge: asked + written },
        { href: `${base}/pengumuman-keputusan`, label: t.nav.resultReleases, icon: 'bell' },
      ],
    },
    {
      title: t.nav.groupProgramme,
      items: [
        { href: `${base}/institusi`, label: t.nav.institutions, icon: 'building', bar: true },
        // A requirement belongs to its programme.
        { href: `${base}/program`, also: [`${base}/syarat`], label: t.nav.programmes, icon: 'programme', bar: true },
        { href: `${base}/data-belum-lengkap`, also: [`${base}/draf-kerjaya`, `${base}/terjemahan`], label: t.nav.quality, icon: 'pulse' },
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
        { href: `${base}/terjemahan`, label: t.nav.translations, icon: 'languages' },
      ]}
      account={{ name: account.name, email: account.email, tag: account.superAdmin ? t.superAdmin.tag : undefined }}
      t={{ nav: t.nav, find: t.find, consoleName: t.consoleName }}
      labels={{ toggle: dict.nav.toggleSidebar, signOut: dict.auth.signOut }}
      language={dict.language}
    />
  );
}
