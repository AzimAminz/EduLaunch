import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { BulkTasks } from '@/components/admin/bulk-tasks';
import type { AdminIconName } from '@/components/admin/icons';
import { TaskGroupList } from '@/components/admin/task-groups';
import { AdminHeading, AdminTabs, EmptyState, LoadError, Pagination } from '@/components/admin/ui';
import { getTasks, type AdminTasks } from '@/lib/admin/api';
import { listParamEntries, pageOf, readListParams } from '@/lib/admin/list-params';
import { bulkTasks, groupTasks } from '@/lib/admin/task-groups';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

const TABS = ['toReview', 'returned', 'myDrafts', 'othersDrafts', 'waiting'] as const;
type Tab = (typeof TABS)[number];
const TAB_ICON: Record<Tab, AdminIconName> = { toReview: 'eye', returned: 'undo', myDrafts: 'pencil', othersDrafts: 'users', waiting: 'clock' };

/** Review: everything not yet published, one row per programme. Opens on the first tab that has something in it. */
export default async function TasksPage({ params, searchParams }: PageProps<'/[lang]/admin/tugasan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.tasks.title} intro={dict.admin.tasks.intro} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <Inbox locale={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Inbox({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const account = await requireRole(locale, 'admin');
  const t = dict.admin.tasks;
  const sp = await searchParams;
  let tasks: AdminTasks;
  try {
    tasks = await getTasks((await getAccessToken())!);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const groups = Object.fromEntries(TABS.map((key) => [key, groupTasks(tasks[key])])) as Record<Tab, ReturnType<typeof groupTasks>>;
  const tab: Tab = TABS.find((x) => x === sp.tab) ?? TABS.find((x) => groups[x].length > 0) ?? 'toReview';
  const list = readListParams(sp, ['updated'], 'updated');
  const shown = pageOf(groups[tab], list.page, list.pageSize);
  // Other admins' drafts: a super admin publishes them in one go (sent and approved); anyone else sends them on.
  const bulk = tab === 'toReview' ? 'approve' : tab === 'othersDrafts' ? (account.superAdmin ? 'approve' : 'submit') : tab === 'myDrafts' || tab === 'returned' ? 'submit' : null;
  const href = (key: Tab, page = 1, pageSize = list.pageSize) => `/${locale}/admin/tugasan?${new URLSearchParams([['tab', key], ...listParamEntries({ ...list, page, pageSize }, 'updated')])}`;
  const rows = shown.items.length ? (
    <TaskGroupList groups={shown.items} locale={locale} dict={dict} now={new Date().getTime()} selectable={!!bulk} from={href(tab, shown.page)} />
  ) : (
    <EmptyState done text={t.empty[tab]} />
  );
  return (
    <>
      <AdminTabs label={t.title} items={TABS.map((key) => ({ href: href(key), label: t.tabs[key], icon: TAB_ICON[key], current: key === tab, count: groups[key].length, alert: key === 'toReview' || key === 'returned' }))} />
      {bulk ? (
        // Send many drafts, or approve many items, at once; each still follows the one-at-a-time rules.
        <BulkTasks key={tab} locale={locale} action={bulk} total={shown.items.filter((g) => bulkTasks(g).length > 0).length} t={t.bulk} errors={dict.admin.errors}>
          {rows}
        </BulkTasks>
      ) : (
        rows
      )}
      <Pagination page={shown.page} pageSize={list.pageSize} total={groups[tab].length} href={(p) => href(tab, p)} sizeHref={(size) => href(tab, 1, size)} t={dict.admin.pagination} />
    </>
  );
}
