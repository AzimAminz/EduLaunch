import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { StudyFieldGroups, StudyFields } from '@edulaunch/contracts';
import { ReadSkillsList, SkillsCourses } from '@/components/admin/skills-courses';
import { AdminHeading, Callout, EmptyState, Explain, LoadError, timeAgo } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getSkills, type SkillsAnswer } from '@/lib/admin/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Kursus kemahiran": the SKM and DKM courses JPK's accredited centres teach, read from JPK's own list once a week, and
 * the field of study the AI put each in (Kolej Vokasional courses too). The admin only corrects a field that is wrong.
 */
export default async function SkillsCoursesPage({ params }: PageProps<'/[lang]/admin/kursus-kemahiran'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <Courses locale={lang} dict={dict} />
    </Suspense>
  );
}

async function Courses({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.skills;
  let answer: SkillsAnswer;
  try {
    answer = await getSkills((await getAccessToken())!);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const { run, readAt, courses } = answer;
  const groups = StudyFieldGroups.map((g) => ({ name: dict.roadmap.groups[g], fields: StudyFields.filter((f) => f.group === g).map((f) => ({ key: f.key as string, name: f[locale] })) }));
  const when = readAt && timeAgo(readAt, new Date().getTime(), dict.admin);
  const changed = run?.status === 'done' && (run.added > 0 || run.removed > 0) && run.found !== run.added;
  return (
    <>
      <AdminHeading
        title={dict.admin.nav.skills}
        intro={when ? format(t.readLine, { when }) : t.neverRead}
        actions={<ReadSkillsList locale={locale} t={t} run={run?.status === 'running' ? run : null} />}
      />
      <div className="flex flex-col gap-4">
        {run?.status === 'failed' && <Callout tone="warn">{t.failed}</Callout>}
        {changed && <Callout tone="ok">{format(t.changed, { added: run.added, removed: run.removed })}</Callout>}
        {courses.length === 0 ? <EmptyState text={t.empty} /> : <SkillsCourses locale={locale} courses={courses} groups={groups} t={t} paging={dict.admin.pagination} />}
        <Explain label={t.how}>
          {t.intro}{' '}
          <a href="https://www.myspike.my/index.php?r=umum-pb%2Findex-umum-program" target="_blank" rel="noreferrer" className="font-semibold text-info-ink underline underline-offset-2">
            {t.source}
          </a>
        </Explain>
      </div>
    </>
  );
}
