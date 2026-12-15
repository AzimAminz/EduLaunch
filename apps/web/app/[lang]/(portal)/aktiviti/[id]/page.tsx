import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { ActivityRunner } from '@/components/activities/activity-runner';
import { Pending } from '@/components/ui/pending';
import { getActivity, NotFoundError } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getInterestTest } from '@/lib/interests/api';
import { listActivityAttempts } from '@/lib/profile/api';
import { getAccessToken } from '@/lib/supabase/server';

export default async function ActivityPage({ params }: PageProps<'/[lang]/aktiviti/[id]'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <div className="flex flex-col gap-5">
      <Link href={`/${lang}/aktiviti`} className="self-start text-sm font-semibold text-[#2f5bd3] hover:underline">
        ← {dict.activities.back}
      </Link>
      <Pending label={dict.activities.loading} variant="panels">
        <Activity lang={lang} dict={dict} params={params} />
      </Pending>
    </div>
  );
}

async function Activity({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: PageProps<'/[lang]/aktiviti/[id]'>['params'] }) {
  const t = dict.activities;
  const [{ id }, token] = await Promise.all([params, getAccessToken()]);
  if (!token) notFound();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let activity;
  try {
    activity = await getActivity(id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    return (
      <p role="alert" className="rounded-[18px] border border-line bg-white p-6 text-sm">
        {t.unavailable}
      </p>
    );
  }
  const [attempts, interest] = await Promise.all([listActivityAttempts(token).catch(() => []), getInterestTest(token).catch(() => null)]);
  const attempt = attempts.find((a) => a.activityId === id);
  const en = lang === 'en';
  const pick = (b: { ms: string; en: string }) => (en ? b.en : b.ms);
  const c = activity.content;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="text-[13px] font-semibold text-muted">
          {[(t.types as Record<string, string>)[activity.type] ?? activity.type, activity.minutes ? format(t.minutes, { n: activity.minutes }) : null, format(t.steps, { n: c.steps.length })]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <h1 className="text-[26px] font-bold leading-tight lg:text-[32px]">{en ? (activity.titleEn ?? activity.title) : activity.title}</h1>
        <p className="text-[13px] text-muted">{format(t.field, { field: en ? (activity.fieldNameEn ?? activity.fieldName) : activity.fieldName })}</p>
      </header>
      <ActivityRunner
        locale={lang}
        activityId={activity.id}
        intro={pick(c.intro)}
        outro={pick(c.outro)}
        steps={c.steps.map((s) => ({ prompt: pick(s.prompt), options: s.options.map(pick), answer: s.answer, explain: pick(s.explain) }))}
        initialRating={attempt?.enjoymentRating ?? null}
        initialReflection={attempt?.reflection ?? ''}
        hasInterestResult={Boolean(interest?.result)}
        links={{ field: `/${lang}/teroka?fieldId=${activity.fieldId}`, recommendations: `/${lang}/cadangan`, interest: `/${lang}/penilaian-minat` }}
        t={t}
      />
    </>
  );
}
