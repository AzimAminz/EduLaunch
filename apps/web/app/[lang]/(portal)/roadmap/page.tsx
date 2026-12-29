import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import type { ProgramDetail } from '@edulaunch/contracts';
import { PlanSteps, RoadmapTree } from '@/components/roadmap/roadmap-tree';
import { Pending } from '@/components/ui/pending';
import { getCareers, getProgramme, getReferenceData } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getInterestTest } from '@/lib/interests/api';
import { getMe, getRoadmap, listRecords, listSavedProgrammes } from '@/lib/profile/api';
import { getRecommendations } from '@/lib/recommendation/api';
import { diplomaRecord, isDiplomaHolder } from '@/lib/roadmap/after-diploma';
import type { Route } from '@/lib/roadmap/paths';
import { buildTree, planPath } from '@/lib/roadmap/tree';
import { getAccessToken } from '@/lib/supabase/server';

/**
 * "Roadmap saya": the road from where the student is now as a tree they open one branch at a time (routes, then
 * programmes, then careers), with a panel for each node's details. Above it, the plan in three steps and what to do
 * next; the page itself stays short. Nothing is invented: a branch without data says so.
 */
export default async function RoadmapPage() {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.roadmap;
  return (
    <div className="flex flex-col gap-5">
      <header className="relative flex flex-col gap-2 sm:pr-40">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t.eyebrow}</p>
        <h1 className="text-[28px] font-bold leading-tight lg:text-[36px]">{t.title}</h1>
        <p className="text-[15px] text-muted">{t.intro}</p>
        <Image src="/illustrations/rimau-waving.png" alt="" width={120} height={120} className="pointer-events-none absolute -top-4 right-0 hidden sm:block" />
      </header>
      <Pending label={t.loading} variant="panels">
        <Roadmap lang={lang} dict={dict} />
      </Pending>
    </div>
  );
}

async function Roadmap({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const t = dict.roadmap;
  const tt = t.tree;
  const token = await getAccessToken();
  if (!token) notFound();
  const [me, recs, saved, plan, records, interest, reference] = await Promise.all([
    getMe(token).catch(() => null),
    getRecommendations(token, lang).catch(() => null),
    listSavedProgrammes(token).catch(() => []),
    getRoadmap(token).catch(() => null),
    listRecords(token).catch(() => []),
    getInterestTest(token).catch(() => null),
    getReferenceData().catch(() => null),
  ]);
  const level = me?.educationLevel ?? null;
  if (!level)
    return (
      <section className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-6">
        <p className="text-sm">{t.needLevel}</p>
        <Link href={`/${lang}/profil#tahap`} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white">
          {t.chooseLevel}
        </Link>
      </section>
    );

  const items = recs?.items ?? [];
  const school = level === 'form1_3';
  const steps = plan?.steps ?? [];
  const planStep = steps.find((s) => s.type === 'programme') ?? null;
  const planCareer = steps.find((s) => s.type === 'career')?.label ?? null;
  const planRoute = steps.find((s) => s.type === 'route')?.label ?? null;
  const planProgramme: ProgramDetail | null = planStep?.programId ? await getProgramme(planStep.programId, lang).catch(() => null) : null;

  const diplomaHolder = isDiplomaHolder(level, me?.higherQualification ?? null);
  const diploma = diplomaHolder ? diplomaRecord(records) : null;
  const diplomaCareers = diploma?.necCode ? await getCareers(diploma.necCode).catch(() => null) : null;

  const nowLabel =
    school && me?.formYear
      ? format(dict.onboarding.levels.form1_3.short, { form: me.formYear })
      : me?.higherQualification
        ? format(dict.home.after, { name: dict.higher.shortNames[me.higherQualification] })
        : dict.onboarding.levels[level].title;

  const root = buildTree({
    level,
    higherQualification: me?.higherQualification ?? null,
    nowLabel,
    lang,
    items,
    plan: { programId: planStep?.programId ?? null, career: planCareer },
    planProgramme: planProgramme ? { id: planProgramme.id, name: planProgramme.name, studyLevel: planProgramme.studyLevel, institutionId: planProgramme.institutionId, durationSemesters: planProgramme.durationSemesters } : null,
    institution: (id) => reference?.institutions.find((i) => i.id === id)?.name ?? '—',
    isCollege: (id) => reference?.institutions.find((i) => i.id === id)?.type === 'vocational_college',
    institutionShort: (id) => reference?.institutions.find((i) => i.id === id)?.shortName ?? null,
    levelName: (studyLevel) => (dict.levels as Record<string, string>)[studyLevel] ?? studyLevel,
    diploma: diplomaHolder ? { hasResult: diploma !== null, nec: diploma?.necCode ?? null, groups: diplomaCareers && diplomaCareers.match !== 'none' ? diplomaCareers.groups : [] } : null,
    recommendationsHref: `/${lang}/cadangan`,
    resultsHref: `/${lang}/dokumen`,
    interestHref: `/${lang}/penilaian-minat`,
    t: { routes: t.routes, ...tt.nodes },
  });

  const columns = school
    ? [tt.columns.now, tt.columns.path, tt.columns.stream]
    : diplomaHolder
      ? [tt.columns.now, tt.columns.path, tt.columns.next, tt.columns.career]
      : [tt.columns.now, tt.columns.route, tt.columns.programme, tt.columns.career];

  // The plan in three steps (not for Form 1–3, who choose a stream, not a programme).
  const routeName =
    diplomaHolder && planRoute === 'degree'
      ? tt.nodes.paths.degree
      : planRoute && planRoute in t.routes
        ? t.routes[planRoute as Route].name
        : planCareer && !planStep && diplomaHolder
          ? tt.nodes.paths.work
          : null;
  const planSteps = [
    { label: tt.steps.route, value: routeName },
    { label: tt.steps.programme, value: planProgramme?.name ?? planStep?.label ?? (routeName && !planStep && planCareer ? '—' : null) },
    { label: tt.steps.career, value: planCareer },
  ];
  const hint = planCareer ? tt.steps.hintDone : planStep ? tt.steps.hintCareer : tt.steps.hintRoute;

  // What to do next, from what the student has and has not done.
  const hasResults = school ? records.some((r) => r.qualification === 'school') : records.some((r) => r.qualification === 'spm' || r.qualification === me?.higherQualification);
  const target = planProgramme;
  const rec = target ? items.find((i) => i.programId === target.id) : undefined;
  const actions: Array<{ text: string; href: string; done: boolean }> = [
    { text: t.actions.results, href: `/${lang}/dokumen`, done: hasResults },
    { text: t.actions.interest, href: `/${lang}/penilaian-minat`, done: Boolean(interest?.result) },
    ...(school
      ? []
      : target
        ? [
            { text: format(t.actions.check, { programme: target.name }), href: `/${lang}/teroka/${target.id}`, done: rec?.eligibility === 'eligible' && !rec.details.generalOnly },
            { text: format(t.actions.save, { programme: target.name }), href: `/${lang}/teroka/${target.id}`, done: saved.some((s) => s.programId === target.id) },
          ]
        : []),
    ...(level === 'form4_5' ? [{ text: t.actions.targets, href: `/${lang}/dokumen`, done: records.some((r) => r.kind === 'target') }] : []),
  ];

  return (
    <>
      {!school && <PlanSteps t={tt} steps={planSteps} hint={hint} canClear={steps.length > 0} />}

      <section aria-labelledby="tree-title" className="flex flex-col gap-3 rounded-[22px] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 id="tree-title" className="text-[17px] font-bold">
              {tt.label}
            </h2>
            <p className="text-[13px] text-muted">{tt.intro}</p>
          </div>
          <ul className="flex gap-3 text-[12px] text-muted" aria-hidden>
            <li className="flex items-center gap-1.5">
              <span className="size-3 rounded-[4px] bg-mint ring-2 ring-[#1f8a5b]" />
              {tt.legendPlan}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-3 rounded-[4px] border-2 border-dashed border-line" />
              {tt.legendMuted}
            </li>
          </ul>
        </div>
        <RoadmapTree
          lang={lang}
          t={tt}
          routes={t.routes}
          root={root}
          initialOpen={planPath(root)}
          columns={columns}
          links={{ results: `/${lang}/dokumen`, recommendations: `/${lang}/cadangan`, interest: `/${lang}/penilaian-minat`, profile: `/${lang}/profil#tahap` }}
        />
      </section>

      <NextStep t={t} actions={actions} />
    </>
  );
}

/** One next step in view; the full list folds open. */
function NextStep({ t, actions }: { t: Dictionary['roadmap']; actions: Array<{ text: string; href: string; done: boolean }> }) {
  const next = actions.find((a) => !a.done);
  return (
    <section aria-labelledby="next-title" className="flex flex-col gap-2 rounded-[22px] bg-blue p-5 sm:p-6">
      <h2 id="next-title" className="text-[17px] font-bold">
        {t.tree.next.title}
      </h2>
      {next ? (
        <Link href={next.href} className="flex min-h-11 items-center justify-between gap-3 rounded-[12px] bg-white px-4 py-2 text-[15px] font-semibold hover:bg-white/80">
          <span>{next.text}</span>
          <span aria-hidden>→</span>
        </Link>
      ) : (
        <p className="text-sm">{t.tree.next.done}</p>
      )}
      <details className="group">
        <summary className="cursor-pointer text-[13px] font-semibold text-muted hover:text-navy">{format(t.tree.next.all, { count: actions.length })}</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {actions.map((a) => (
            <li key={a.text}>
              <Link href={a.href} className={`flex items-start gap-2 rounded-[10px] px-2 py-1.5 text-sm hover:bg-white/60 ${a.done ? 'text-muted line-through' : 'font-semibold'}`}>
                <span aria-hidden className={a.done ? 'text-[#1f8a5b]' : ''}>
                  {a.done ? '✓' : '○'}
                </span>
                <span>
                  {a.done && <span className="sr-only">{t.actions.doneLabel} </span>}
                  {a.text}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
