import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { lang as rootLang } from 'next/root-params';
import { ComparePicker, CompareTick } from '@/components/compare/compare-picker';
import { SaveButton } from '@/components/saved/save-button';
import { Pending } from '@/components/ui/pending';
import { getProgramme, getReferenceData } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { listSavedProgrammes } from '@/lib/profile/api';
import { getEligibility, getRecommendations, type EligibilityAnswer } from '@/lib/recommendation/api';
import { standingOf } from '@/lib/recommendation/standing';
import { pageForViewSwitch, pageItems, pageSizeFor, savedHref, savedViewOf } from '@/lib/saved/pagination';
import { getAccessToken } from '@/lib/supabase/server';

/** Where the student stands; when it cannot be checked, why (the programme's routes, missing results, no requirements yet). */
type Status = 'eligible' | 'general_only' | 'almost' | 'not_yet' | 'no_route' | 'ask_university' | 'no_results' | 'no_requirement';
const STATUS_DOT: Record<Status, string> = {
  eligible: 'bg-ok',
  general_only: 'bg-info',
  almost: 'bg-warn',
  not_yet: 'bg-bad',
  no_route: 'bg-idle',
  ask_university: 'bg-idle',
  no_results: 'bg-idle',
  no_requirement: 'bg-idle',
};

/**
 * "Program disimpan": the programmes the student is following, newest first, each with where they stand (from their
 * recommendations, or checked on the spot for a programme outside that list). Two or
 * three can be ticked and compared (/banding).
 */
export default async function SavedPage({ searchParams }: PageProps<'/[lang]/simpanan'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.saved;
  return (
    <Pending label={t.loading} variant="panels">
      <SavedList lang={lang} dict={dict} searchParams={searchParams} />
    </Pending>
  );
}

const Title = ({ children }: { children: string }) => <h1 className="text-[28px] font-bold leading-tight lg:text-[36px]">{children}</h1>;

const statusOf = (answer: EligibilityAnswer | null): Status => (!answer ? 'no_requirement' : answer.state === 'checked' ? standingOf(answer.status, answer.generalOnly) : answer.state === 'no_route' && answer.askUniversity ? 'ask_university' : answer.state);

async function SavedList({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: PageProps<'/[lang]/simpanan'>['searchParams'] }) {
  const t = dict.saved;
  const [sp, token] = await Promise.all([searchParams, getAccessToken()]);
  if (!token) notFound();
  let saved: Awaited<ReturnType<typeof listSavedProgrammes>>;
  try {
    saved = await listSavedProgrammes(token);
  } catch {
    return (
      <>
        <Title>{t.title}</Title>
        <p role="alert" className="rounded-[22px] bg-white p-6 text-sm">
          {t.unavailable}
        </p>
      </>
    );
  }
  if (saved.length === 0)
    return (
      <>
        <Title>{t.title}</Title>
        <section className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-6 sm:p-8">
          <h2 className="text-[20px] font-bold">{t.emptyTitle}</h2>
          <p className="text-sm text-muted">{t.emptyBody}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${lang}/cadangan`} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90">
              {dict.nav.recommendations}
            </Link>
            <Link href={`/${lang}/teroka`} className="inline-flex h-11 items-center rounded-[12px] border border-line bg-white px-5 text-sm font-semibold hover:bg-bg">
              {dict.nav.explore}
            </Link>
          </div>
        </section>
      </>
    );

  const newest = [...saved].sort((a, b) => (b.savedAt?.getTime() ?? 0) - (a.savedAt?.getTime() ?? 0));
  const view = savedViewOf(sp.view);
  const pageSize = pageSizeFor(view);
  const totalPages = Math.max(1, Math.ceil(newest.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(String(sp.page ?? ''), 10) || 1));
  const shown = newest.slice((page - 1) * pageSize, page * pageSize);
  const gridHref = savedHref(lang, 'grid', pageForViewSwitch(page, view, 'grid', newest.length));
  const listHref = savedHref(lang, 'list', pageForViewSwitch(page, view, 'list', newest.length));

  const [recs, reference] = await Promise.all([getRecommendations(token, lang).catch(() => null), getReferenceData().catch(() => null)]);
  const inList = new Map((recs?.items ?? []).map((i) => [i.programId, i]));
  // Each saved programme: its facts from the catalogue, and where the student stands.
  const rows = await Promise.all(
    shown.map(async (s) => {
      const rec = inList.get(s.programId);
      const [programme, answer] = await Promise.all([getProgramme(s.programId, lang).catch(() => null), rec ? Promise.resolve(null) : getEligibility(token, s.programId).catch(() => null)]);
      return { saved: s, programme, status: rec ? standingOf(rec.eligibility, rec.details.generalOnly) : statusOf(answer), name: programme?.name ?? rec?.programName ?? null };
    }),
  );

  const toggle = (to: 'grid' | 'list', href: string, label: string, icon: ReactNode) => (
    <Link
      href={href}
      aria-label={label}
      title={label}
      aria-current={view === to ? 'true' : undefined}
      className={`flex size-11 items-center justify-center rounded-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 ${view === to ? 'bg-white text-navy' : 'text-muted hover:text-navy'}`}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        {icon}
      </svg>
    </Link>
  );

  return (
    <ComparePicker action={`/${lang}/banding`} savedIds={newest.map((s) => s.programId)} t={t.compare}>
      <header className="flex items-center justify-between gap-3">
        <Title>{t.title}</Title>
        <div role="group" aria-label={t.viewMode} className="flex shrink-0">
          {toggle('grid', gridHref, t.grid, <path d="M2 2h4.5v4.5H2zM9.5 2H14v4.5H9.5zM2 9.5h4.5V14H2zM9.5 9.5H14V14H9.5z" />)}
          {toggle('list', listHref, t.list, <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />)}
        </div>
      </header>

      <ul className={view === 'grid' ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col divide-y divide-line rounded-[22px] bg-white'}>
        {rows.map(({ saved: s, programme, status, name }) => {
          const institution = reference?.institutions.find((i) => i.id === programme?.institutionId)?.name ?? dict.recommendations.streamProvider;
          const years = programme?.durationSemesters ? format(dict.recommendations.years, { n: programme.durationSemesters / 2 }) : null;
          const level = programme ? ((dict.levels as Record<string, string>)[programme.studyLevel] ?? programme.studyLevel) : null;
          const facts = [level, years].filter(Boolean).join(' · ');
          // The name opens the programme, and its link covers the whole card; the bookmark and the tick sit above it.
          const title = name ? (
            <Link href={`/${lang}/teroka/${s.programId}`} className="text-[17px] font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-navy/40">
              {name}
            </Link>
          ) : (
            <p className="text-[17px] font-semibold leading-snug text-muted">{t.gone}</p>
          );
          const standing = name && (
            <span className="flex min-w-0 items-center gap-2 text-[13px]">
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${STATUS_DOT[status]}`} />
              {status === 'eligible' || status === 'general_only' || status === 'almost' || status === 'not_yet' ? dict.recommendations.status[status] : t.cannotCheck[status]}
            </span>
          );
          const tick = name && <CompareTick id={s.programId} name={name} t={t.compare} />;
          const bookmark = <SaveButton locale={lang} programId={s.programId} programName={name ?? undefined} initialSaved t={t.button} tone="bare" className="-mr-2.5 -mt-2.5 shrink-0" />;

          return view === 'grid' ? (
            <li key={s.programId} className="relative flex flex-col gap-5 rounded-[22px] bg-white p-5 transition-shadow hover:shadow-[0_6px_24px_rgb(20_39_71/0.08)] has-checked:ring-2 has-checked:ring-navy">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1.5">
                  {title}
                  {programme && (
                    <p className="text-[13px] leading-relaxed text-muted">
                      {institution}
                      <br />
                      {facts}
                    </p>
                  )}
                </div>
                {bookmark}
              </div>
              <div className="mt-auto flex items-center justify-between gap-3">
                {standing}
                {tick}
              </div>
            </li>
          ) : (
            <li key={s.programId} className="relative flex items-start gap-3 p-5 first:rounded-t-[22px] last:rounded-b-[22px] hover:bg-navy/[0.02] has-checked:bg-blue/50">
              <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  {title}
                  {programme && <p className="text-[13px] text-muted">{[institution, facts].filter(Boolean).join(' · ')}</p>}
                </div>
                <div className="flex items-center justify-between gap-3 sm:w-[300px] sm:shrink-0">
                  {standing}
                  {tick}
                </div>
              </div>
              <span className="sm:self-center sm:pt-2.5">{bookmark}</span>
            </li>
          );
        })}
      </ul>

      {totalPages > 1 && (
        <nav aria-label={t.pages} className="flex flex-wrap items-center justify-center gap-4 text-sm tabular-nums">
          {page > 1 && (
            <>
              <Link href={savedHref(lang, view, 1)} aria-label={t.first} className="text-muted transition-colors hover:text-navy">
                &laquo;
              </Link>
              <Link href={savedHref(lang, view, page - 1)} aria-label={t.previous} className="text-muted transition-colors hover:text-navy">
                &lsaquo;
              </Link>
            </>
          )}
          {pageItems(page, totalPages).map((item, i) =>
            item === 'ellipsis' ? (
              <span key={`e-${i}`} aria-hidden className="text-muted">
                &hellip;
              </span>
            ) : item === page ? (
              <span key={item} aria-current="page" className="font-bold text-navy underline decoration-2 underline-offset-4">
                {item}
              </span>
            ) : (
              <Link key={item} href={savedHref(lang, view, item)} className="text-muted transition-colors hover:text-navy">
                {item}
              </Link>
            ),
          )}
          {page < totalPages && (
            <>
              <Link href={savedHref(lang, view, page + 1)} aria-label={t.next} className="text-muted transition-colors hover:text-navy">
                &rsaquo;
              </Link>
              <Link href={savedHref(lang, view, totalPages)} aria-label={t.last} className="text-muted transition-colors hover:text-navy">
                &raquo;
              </Link>
            </>
          )}
        </nav>
      )}
    </ComparePicker>
  );
}
