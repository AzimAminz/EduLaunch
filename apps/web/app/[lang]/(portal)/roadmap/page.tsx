import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { StudyFieldGroups, StudyFields, studyField } from '@edulaunch/contracts';
import { AskField, type FieldOption } from '@/components/roadmap/field-picker';
import { RoadMap, type SavedPath } from '@/components/roadmap/road-map';
import type { Choice, Choices } from '@/components/roadmap/programme-list';
import { TargetPlanner, type OtherWay } from '@/components/roadmap/targets';
import { Pending } from '@/components/ui/pending';
import { getCareers, getReferenceData, getTranslator, localName } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getMe, getRoadmap } from '@/lib/profile/api';
import { getPersonalRoadmap } from '@/lib/roadmap/api';
import type { Picks } from '@/lib/roadmap/questions';
import { OtherQualifications, Qualifications, type Qualification, type Roadmap } from '@/lib/roadmap/types';
import { TONES, careerTiers, reasonTexts, requirementsOf, routeViews } from '@/lib/roadmap/view';
import { getAccessToken } from '@/lib/supabase/server';

type SearchParams = PageProps<'/[lang]/roadmap'>['searchParams'];

/**
 * "Roadmap saya": the way from where the student is now to one field of study (never to one university), and the grades
 * to aim for. The recommendation service works it out from the student's results, interests and the published
 * requirements. It asks for the field first and keeps the answer. The page itself says little: the map, whose stops open the choices (the programmes
 * or courses of the field, careers to aim for) and the requirements, and the grades.
 */
export default async function RoadmapPage({ searchParams }: PageProps<'/[lang]/roadmap'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.roadmap;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[28px] font-bold leading-tight lg:text-[36px]">{t.title}</h1>
      <Pending label={t.loading} variant="panels">
        <Journey lang={lang} dict={dict} searchParams={searchParams} />
      </Pending>
    </div>
  );
}

/** Stages with a programme of their own behind them. */
const HOLDS: readonly Qualification[] = ['certificate', 'skm', 'svm', 'foundation', 'matriculation', 'stpm', 'a_level', 'diploma', 'dvm', 'dkm'];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;
const MISSING: Record<Roadmap['missing'][number], string> = { results: 'dokumen', spm: 'dokumen', interest: 'penilaian-minat', cgpa: 'dokumen', muet: 'dokumen', study: 'dokumen' };

async function Journey({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const t = dict.roadmap;
  const token = await getAccessToken();
  if (!token) notFound();
  const query = await searchParams;
  const as = OtherQualifications.find((q) => q === one(query.sebagai)) ?? null;
  const [me, plan, reference, tr] = await Promise.all([getMe(token).catch(() => null), getRoadmap(token).catch(() => null), getReferenceData().catch(() => null), getTranslator(lang)]);
  if (!me?.educationLevel)
    return (
      <section className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-6">
        <p className="text-sm">{t.needLevel}</p>
        <Link href={`/${lang}/profil#tahap`} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white">{t.chooseLevel}</Link>
      </section>
    );

  const goal = plan?.steps.find((s) => s.type === 'field')?.label ?? null;
  // Each qualification of the path, followed by the programme chosen there.
  const path: Qualification[] = [];
  const picks: Picks = {};
  for (const s of plan?.steps ?? []) {
    const q = s.type === 'route' ? Qualifications.find((x) => x === s.label) : undefined;
    if (q) path.push(q);
    else if (s.type === 'programme' && path.length) picks[path[path.length - 1]!] = s.label;
  }
  const goalPath: SavedPath | null = path[0] ? { route: path[0], end: path[path.length - 1]!, picks } : null;
  const goalCareer = plan?.steps.find((s) => s.type === 'career')?.label ?? null;
  const wanted = one(query.bidang) ?? goal;
  const roadmap = await getPersonalRoadmap(token, { field: wanted, as }).catch(() => null);
  // Without the saved plan the page would ask again, and the answer would replace what the student chose before.
  if (!roadmap || !plan) return <p role="alert" className="rounded-[22px] bg-white p-6 text-sm">{t.unavailable}</p>;

  const subjects = new Map((reference?.subjects ?? []).map((s) => [s.id, localName(s, lang).replace(/ \((sekolah|school)\)$/i, '')]));
  const words = { t, rules: dict.eligibility, subjects };
  const nameOf = (key: string) => studyField(key)?.[lang] ?? key;
  const hrefOf = (key: string) => `/${lang}/roadmap?${new URLSearchParams({ bidang: key, ...(as ? { sebagai: as } : {}) })}#laluan`;
  const typeName = (type: string) => (dict.interest.types as Record<string, { name: string }>)[type]?.name ?? type;
  const school = roadmap.stage === 'lower_secondary';
  const status = (standing: Roadmap['fields'][number]['standing']) => (school ? t.standing.open : t.standing[standing]);
  const nowName = as
    ? t.qualifications[as].name
    : school || roadmap.stage === 'upper_secondary'
      ? me.formYear ? format(t.now.form, { form: me.formYear }) : t.qualifications[roadmap.stage].name
      : format(t.now.after, { name: t.qualifications[roadmap.stage].name });

  const options: FieldOption[] = StudyFieldGroups.flatMap((group) =>
    StudyFields.filter((f) => f.group === group).flatMap((f) => {
      const own = roadmap.fields.find((x) => x.key === f.key);
      if (!own) return [];
      return [{ key: f.key, name: f[lang], search: `${f.ms} ${f.en} ${f.words}`.toLowerCase(), group: t.groups[group], href: hrefOf(f.key), tone: school || !own.route ? 'idle' : TONES[own.standing], status: own.route ? status(own.standing) : t.picks.noRoute } satisfies FieldOption];
    }),
  );
  // The service answers with its best suggestion when no field is asked for; the student is asked first.
  const selected = roadmap.selected?.key === wanted ? roadmap.selected : null;

  const why = reasonTexts(roadmap.picks.find((p) => p.field === selected?.key)?.reasons ?? [], words, typeName);

  return (
    <>
      {(as || roadmap.unverified) && (
        <p className="text-sm text-muted">
          {format(t.now.unverified, { name: t.qualifications[roadmap.stage].name })}{' '}
          {as && <Link href={`/${lang}/roadmap`} className="font-medium text-navy underline underline-offset-4">{t.now.back}</Link>}
        </p>
      )}
      {roadmap.missing.length > 0 && (
        <p className="flex flex-wrap gap-2">
          {roadmap.missing.map((m) => <Link key={m} href={`/${lang}/${MISSING[m]}`} className="inline-flex min-h-11 items-center rounded-full bg-yellow px-4 text-sm font-semibold hover:bg-yellow/85">{t.now.missingItems[m]}</Link>)}
        </p>
      )}

      {!selected && <AskField t={t.picks} close={t.close} fields={options} suggested={roadmap.picks.map((p) => p.field)} home={`/${lang}/roadmap`} keep={!as} />}
      {selected && <Selected lang={lang} dict={dict} roadmap={roadmap} selected={selected} subjects={subjects} fieldName={nameOf(selected.key)} nowName={nowName} why={why} fields={options} mine={!as && goal === selected.key} saved={!as && goal === selected.key ? goalPath : null} target={!as && goal === selected.key ? goalCareer : null} canSave={!as} hrefOf={hrefOf} tr={tr} />}

      {!as && (
        <details className="text-sm text-muted">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center underline underline-offset-4">{t.now.other}</summary>
          <p className="flex flex-wrap gap-2">
            {OtherQualifications.map((q) => <Link key={q} href={`/${lang}/roadmap?sebagai=${q}`} className="inline-flex min-h-11 items-center rounded-full bg-white px-4 font-medium text-navy hover:bg-blue">{t.qualifications[q].name}</Link>)}
          </p>
        </details>
      )}
    </>
  );
}

async function Selected({ lang, dict, roadmap, selected, subjects, fieldName, nowName, why, fields, mine, saved, target, canSave, hrefOf, tr }: {
  lang: Locale;
  dict: Dictionary;
  roadmap: Roadmap;
  selected: NonNullable<Roadmap['selected']>;
  subjects: ReadonlyMap<string, string>;
  fieldName: string;
  nowName: string;
  /** Why this field is suggested, a sentence each; empty for one the student looked up. */
  why: string[];
  fields: FieldOption[];
  mine: boolean;
  saved: SavedPath | null;
  target: string | null;
  canSave: boolean;
  hrefOf: (key: string) => string;
  tr: (text: string) => string;
}) {
  const t = dict.roadmap;
  const answers = await Promise.all(selected.necCodes.map((nec) => getCareers(nec).catch(() => null)));
  const careers = careerTiers(answers.filter((a) => a !== null), lang);
  const routes = routeViews(selected.routes, { t, rules: dict.eligibility, subjects }, roadmap.stage);
  const plan = selected.targets;
  // Teroka searches programme names: the first word group of the field ("Sains Data" of "Sains Data & Kecerdasan Buatan").
  const search = encodeURIComponent((studyField(selected.key)?.ms ?? '').split(/[,&]/)[0]!.trim());
  const explore = { foundation: `/${lang}/teroka?studyLevel=foundation`, diploma: `/${lang}/teroka?studyLevel=diploma&q=${search}`, degree: `/${lang}/teroka?studyLevel=degree&q=${search}` };

  // It belongs to another field and also prepares for this one.
  const related = (from: string | null) => (from ? format(t.choices.related, { field: studyField(from)?.[lang] ?? '' }) : undefined);
  // An English name is held for the whole published name, which may carry more than the short one.
  const list = (level: 'foundation' | 'certificate' | 'diploma' | 'degree', kinds: typeof selected.foundations): Choice[] =>
    kinds.map((k) => ({ id: k.name, name: lang === 'ms' ? k.name : tr(k.source), standing: k.standing, note: related(k.from), href: `/${lang}/teroka?${new URLSearchParams({ studyLevel: level, q: k.name })}` }));
  // JPK's own list; these courses have no page in Teroka.
  const skills = (qualification: 'skm' | 'dkm'): Choice[] =>
    selected.skills
      .filter((s) => s.qualification === qualification)
      .map((s) => ({ id: s.name, name: s.name, standing: null, note: [format(t.choices.skillsNote, { levels: s.levels.length > 1 ? `${s.levels[0]}–${s.levels[s.levels.length - 1]}` : `${s.levels[0]}`, n: s.centres }), related(s.from)].filter(Boolean).join(' · ') }));
  const after3 = (kind: 'school' | 'college'): Choice[] =>
    selected.streams.filter((s) => s.kind === kind).map((s) => ({ id: s.name, name: tr(s.name), standing: s.standing, href: `/${lang}/teroka/${s.programId}`, note: s.opens ? format(t.streams.opens, { open: s.opens.open, total: s.opens.total }) : undefined }));
  const colleges: Choice[] = selected.colleges.map((c) => ({ id: c.name, name: tr(c.name), standing: null, note: related(c.from), href: `/${lang}/teroka/${c.programId}` }));
  const judgedCourses = after3('college');
  const choices: Choices = {
    foundation: list('foundation', selected.foundations),
    certificate: list('certificate', selected.certificates),
    diploma: list('diploma', selected.diplomas),
    degree: list('degree', selected.degrees),
    skm: skills('skm'),
    dkm: skills('dkm'),
    upper_secondary: after3('school'),
    vocational_college: judgedCourses.length ? judgedCourses : colleges,
    svm: colleges,
    dvm: colleges,
  };
  // STPM and matriculation are chosen by stream.
  for (const s of routes.flatMap((r) => r.steps)) if (s.streams.length) choices[s.qualification] = s.streams.map((x) => ({ id: x.id, name: x.name, standing: null, note: x.count }));

  const otherWays: OtherWay[] = [];
  const finished = roadmap.stage === 'spm';
  // Still at school, a subject never taken cannot be raised: the student needs another way as much as one who has finished.
  const stuck = roadmap.stage === 'upper_secondary' && plan?.opens.now === 0 && plan.subjects.some((s) => s.blocks && s.current === null);
  if (plan && (stuck || (finished && plan.opens.now < plan.opens.total))) {
    const best = selected.routes.find((r) => r.standing !== 'not_yet');
    if (best) otherWays.push({ text: format(t.targets.fixedRoute, { name: t.qualifications[best.key].name }), href: null });
    const group = studyField(selected.key)?.group;
    const met = roadmap.fields.filter((f) => f.key !== selected.key && f.standing === 'eligible');
    const near = met.find((f) => studyField(f.key)?.group === group) ?? met[0];
    if (near) otherWays.push({ text: format(t.targets.fixedField, { field: studyField(near.key)?.[lang] ?? '' }), href: hrefOf(near.key) });
    if (finished) otherWays.push({ text: t.targets.fixedRepeat, href: null });
  }
  const entry = plan?.mode === 'degree' && plan.opens.now === 0 ? selected.routes[0]?.steps[0]?.reach?.closest ?? [] : [];
  const blocking = requirementsOf(entry, { t, rules: dict.eligibility, subjects }).filter((r) => !r.met).map((r) => r.text);

  // Grades for a degree say nothing to a student who stops at a diploma to work, so the map shows them only where they fit.
  const grades = plan && (plan.subjects.length > 0 || plan.numbers.length > 0) && (
    <TargetPlanner t={t.targets} plan={plan} names={subjects} generalOnly={selected.routes.some((r) => r.steps[0]?.conditions?.generalOnly)} blocking={blocking} resultsHref={`/${lang}/dokumen`} otherWays={otherWays} />
  );

  return (
    <RoadMap
      key={selected.key}
      t={{ map: t.map, ask: t.ask, detail: t.detail, careers: t.careers, close: t.close, choices: t.choices, streams: t.streams, standing: t.standing, next: t.next, picks: t.picks }}
      field={selected.key}
      fieldName={fieldName}
      now={nowName}
      afterSpm={roadmap.stage === 'spm' || roadmap.stage === 'upper_secondary'}
      why={why}
      home={`/${lang}/roadmap`}
      mine={mine}
      routes={routes}
      careers={careers}
      saved={saved}
      holds={canSave && HOLDS.includes(roadmap.stage) ? { qualification: roadmap.stage, name: t.qualifications[roadmap.stage].name, pick: null } : null}
      target={target}
      explore={explore}
      canSave={canSave}
      choices={choices}
      spmOnly={roadmap.stage === 'spm' || roadmap.stage === 'upper_secondary'}
      fields={fields}
      suggested={roadmap.picks.map((p) => p.field)}
      degreeNotes={grades}
      diplomaNotes={plan?.goal === 'diploma' ? grades : null}
    />
  );
}
