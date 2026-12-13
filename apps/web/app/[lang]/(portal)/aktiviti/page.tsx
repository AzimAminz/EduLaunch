import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { Pending } from '@/components/ui/pending';
import { listActivities } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { listActivityAttempts } from '@/lib/profile/api';
import { getAccessToken } from '@/lib/supabase/server';

/** "Aktiviti penerokaan": short tasks from a field; the student's rating nudges their interest match for it. */
export default async function ActivitiesPage() {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.activities;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-[28px] font-bold leading-tight lg:text-[36px]">{t.title}</h1>
        <p className="text-[15px] text-muted">{t.intro}</p>
      </header>
      <Pending label={t.loading} variant="panels">
        <ActivityList lang={lang} dict={dict} />
      </Pending>
    </div>
  );
}

async function ActivityList({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const t = dict.activities;
  const token = await getAccessToken();
  if (!token) notFound();
  const [activities, attempts] = await Promise.all([listActivities().catch(() => null), listActivityAttempts(token).catch(() => [])]);
  if (!activities)
    return (
      <p role="alert" className="rounded-[18px] border border-line bg-white p-6 text-sm">
        {t.unavailable}
      </p>
    );
  if (!activities.length) return <p className="rounded-[18px] bg-white p-6 text-sm text-muted">{t.empty}</p>;
  const done = new Map(attempts.map((a) => [a.activityId, a]));
  const en = lang === 'en';
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {activities.map((a) => {
        const attempt = done.get(a.id);
        const type = (t.types as Record<string, string>)[a.type] ?? a.type;
        return (
          <li key={a.id} className="flex flex-col gap-3 rounded-[18px] bg-white p-5">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
              <span className="rounded-full bg-bg px-2.5 py-1 text-muted">{type}</span>
              {a.minutes && <span className="text-muted">{format(t.minutes, { n: a.minutes })}</span>}
              {attempt && <span className="rounded-full bg-mint px-2.5 py-1 text-[#145c3b]">{t.done}</span>}
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-[17px] font-semibold leading-snug">{en ? (a.titleEn ?? a.title) : a.title}</h2>
              <p className="text-[13px] text-muted">{format(t.field, { field: en ? (a.fieldNameEn ?? a.fieldName) : a.fieldName })}</p>
              {(en ? (a.summaryEn ?? a.summary) : a.summary) && <p className="text-sm">{en ? (a.summaryEn ?? a.summary) : a.summary}</p>}
            </div>
            <div className="mt-auto flex items-center justify-between gap-3">
              {attempt?.enjoymentRating ? <span className="text-[13px] text-muted">{format(t.yourRating, { rating: attempt.enjoymentRating })}</span> : <span />}
              <Link
                href={`/${lang}/aktiviti/${a.id}`}
                className={`inline-flex h-11 items-center rounded-[12px] px-5 text-sm font-semibold ${attempt ? 'border border-line bg-white hover:bg-bg' : 'bg-navy text-white hover:bg-navy/90'}`}
              >
                {attempt ? t.again : t.start}
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
