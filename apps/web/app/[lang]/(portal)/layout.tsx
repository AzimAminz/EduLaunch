import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { PortalBreadcrumbs } from '@/components/portal/breadcrumbs';
import { Sidebar } from '@/components/portal/sidebar';
import { studentNav } from '@/components/portal/student-nav';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getMe } from '@/lib/profile/api';
import { unreadNotificationCount } from '@/lib/engagement/api';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/** Student portal frame: sidebar on the left (a menu on phones), page content in a 1088px column. */
export default async function PortalLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[10px] focus:bg-navy focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-yellow">
        {dict.nav.skipToContent}
      </a>
      {/* The account (cookies) and the language switch (query string) are request-time data. */}
      <Suspense fallback={<div className="hidden w-[272px] shrink-0 border-r border-line bg-white lg:block" />}>
        <PortalSidebar locale={lang} dict={dict} />
      </Suspense>
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-12 pt-6 focus:outline-none sm:px-6 lg:px-10 lg:pt-9">
        <div className="mx-auto flex max-w-[1088px] flex-col gap-[22px]">
          <PortalBreadcrumbs
            locale={lang}
            nav={dict.nav}
            settingsSections={{
              profil: dict.settings.sections.profil.title,
              akademik: dict.settings.sections.akademik.title,
              'log-masuk': dict.settings.sections['log-masuk'].title,
              notifikasi: dict.settings.sections.notifikasi.title,
              privasi: dict.settings.sections.privasi.title,
            }}
          />
          {children}
        </div>
      </main>
    </div>
  );
}

async function PortalSidebar({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  // Students only; admins are sent to the admin console.
  const account = await requireRole(locale, 'student');
  // The level decides which menu items apply (no Merit Lab before Form 4); the full menu if it cannot be read.
  const token = await getAccessToken();
  const [level, unread] = token
    ? await Promise.all([getMe(token).then((me) => me.educationLevel).catch(() => null), unreadNotificationCount(token).then((r) => r.count).catch(() => 0)])
    : [null, 0];
  return (
    <Sidebar
      locale={locale}
      {...studentNav(locale, dict.nav, level, { updates: unread })}
      homeHref={`/${locale}/utama`}
      labels={{ toggleSidebar: dict.nav.toggleSidebar, signOut: dict.auth.signOut, signedInAs: dict.auth.signedInAs, viewProfile: dict.auth.viewProfile }}
      logoutConfirm={dict.auth.logoutConfirm}
      language={dict.language}
      account={{ name: account.name, email: account.email, avatarUrl: account.avatarUrl, href: `/${locale}/tetapan` }}
    />
  );
}
