import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { GradeScales, hasSubjectGrades, type MatriculationStream } from '@edulaunch/contracts';
import { HigherResultsForm } from '@/components/academic/higher-results-form';
import { RecordHistory } from '@/components/academic/record-history';
import { SubjectTable } from '@/components/academic/subject-table';
import { fieldName, getReferenceData, localNec } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getCurrentRecord, getMe, listRecords } from '@/lib/profile/api';
import { examYearsFor, gradesFor, higherChoicesFor, recordFormFor, formTabsFor, rowsForStream, type HigherQualification, type RecordVariant } from '@/lib/profile/records';
import { subjectOptions, toRows } from '@/lib/profile/form-rows';
import { getAccessToken } from '@/lib/supabase/server';
import { Pending } from '@/components/ui/pending';

const SIDE_IMAGE: Record<RecordVariant, string> = {
  school: '/illustrations/rimau-waving.png',
  target: '/illustrations/rimau-compass.png',
  actual: '/illustrations/rimau-shield.png',
  basic: '/illustrations/rimau-shield.png',
};

type SearchParams = PageProps<'/[lang]/dokumen'>['searchParams'];

/**
 * "Keputusan peperiksaan": the results form for the student's level (Figma: Profil akademik · …) and their saved records.
 * After pre-university or diploma there are two parts: the qualification (CGPA, MUET…) and the basic SPM results.
 */
export default async function AcademicPage({ searchParams }: PageProps<'/[lang]/dokumen'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    // The student's level and results are request-time data.
    <Pending label={dict.academic.loading} variant="form">
      <Academic lang={lang} dict={dict} searchParams={searchParams} />
    </Pending>
  );
}


/** Loads the level, the student's history and the subject list. */
async function loadBasics(token: string) {
  try {
    const me = await getMe(token);
    if (!me.educationLevel) return { state: 'noLevel' as const };
    const [history, reference] = await Promise.all([listRecords(token), getReferenceData()]);
    return { state: 'ready' as const, level: me.educationLevel, formYear: me.formYear, higherQualification: me.higherQualification, history, reference };
  } catch {
    return { state: 'error' as const };
  }
}

async function loadRecord(token: string, ...key: Parameters<typeof getCurrentRecord> extends [string, ...infer R] ? R : never) {
  try {
    return { ok: true as const, record: await getCurrentRecord(token, ...key) };
  } catch {
    return { ok: false as const };
  }
}

async function Academic({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const t = dict.academic;
  const token = await getAccessToken();
  if (!token) notFound();
  const query = await searchParams;
  const param = (name: string) => (typeof query[name] === 'string' ? (query[name] as string) : '');

  const data = await loadBasics(token);
  if (data.state === 'error') return <LoadError text={t.loadError} />;
  if (data.state === 'noLevel') {
    return (
      <section className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-6 lg:p-10">
        <h1 className="text-[28px] font-bold leading-tight">{t.noLevel.title}</h1>
        <p className="text-[15px] text-muted">{t.noLevel.body}</p>
        <Link href={`/${lang}/mula`} className="rounded-[10px] bg-navy px-5 py-3 font-semibold text-white">
          {t.noLevel.action}
        </Link>
      </section>
    );
  }

  const { level, formYear, higherQualification, history, reference } = data;
  const thisYear = new Date().getFullYear();
  const choices = higherChoicesFor(level);
  const showHigher = choices.length > 0 && param('bahagian') !== 'spm';
  const levelTitle = dict.onboarding.levels[level].title.toLocaleUpperCase(lang);

  // ── Pre-university or diploma qualification ──
  if (showHigher) {
    const h = dict.higher;
    const levelKey = level as 'after_preu' | 'after_certificate';
    // The qualification the student chose when setting their level; only its form is shown.
    const qualification: HigherQualification | null = higherQualification && (choices as readonly string[]).includes(higherQualification) ? higherQualification : null;
    if (!qualification) {
      return (
        <section className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-6 lg:p-10">
          <h1 className="text-[28px] font-bold leading-tight">{h.chooseQualification.title}</h1>
          <p className="text-[15px] text-muted">{h.chooseQualification.body}</p>
          <Link href={`/${lang}/profil`} className="rounded-[10px] bg-navy px-5 py-3 font-semibold text-white">
            {h.chooseQualification.action}
          </Link>
        </section>
      );
    }
    const loaded = await loadRecord(token, qualification, 'actual');
    if (!loaded.ok) return <LoadError text={t.loadError} />;
    const record = loaded.record;
    const subjects = hasSubjectGrades(qualification) ? subjectOptions(reference, qualification, lang) : [];

    return (
      <>
        {/* Name the qualification the student chose, e.g. "Kelayakan Matrikulasi". */}
        <Heading eyebrow={`${t.eyebrow} · ${levelTitle}`} title={format(h.titleFor, { name: h.shortNames[qualification] })} intro={h.intros[levelKey]} />
        <SectionTabs lang={lang} dict={dict} current="results" spmMissing={!history.some((r) => r.qualification === 'spm' && r.kind === 'actual')} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section data-reveal className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {h.qualificationLabel}: {h.qualifications[qualification]}
              </p>
              <Link href={`/${lang}/profil`} className="text-sm font-semibold text-[#2f5bd3] hover:underline">
                {h.changeQualification}
              </Link>
            </div>
            <HigherResultsForm
              // Another qualification starts from its own saved values; saving keeps the form (and its notice).
              key={qualification}
              locale={lang}
              qualification={qualification}
              t={h}
              academic={t}
              subjects={subjects}
              grades={hasSubjectGrades(qualification) ? GradeScales[qualification] : []}
              fields={reference.fields.map((f) => ({ value: f.id, label: fieldName(f, lang) })).sort((a, b) => a.label.localeCompare(b.label, lang))}
              necFields={localNec(reference.necFields, lang)}
              years={Array.from({ length: 6 }, (_, i) => thisYear - i)}
              initial={{
                examYear: record?.examYear ?? null,
                cgpa: record?.cgpa ?? null,
                muetBand: record?.muetBand ?? null,
                fieldId: record?.fieldId ?? null,
                programmeName: record?.programmeName ?? null,
                qualificationLevel: record?.qualificationLevel ?? null,
                stream: record?.stream ?? null,
                customFieldName: record?.customFieldName ?? null,
                necCode: record?.necCode ?? null,
                semesterGpas: record?.semesterGpas ?? null,
                // A saved matriculation stream lists its subjects again, with the grades already saved.
                rows: !hasSubjectGrades(qualification)
                  ? []
                  : record?.stream && qualification === 'matriculation'
                    ? rowsForStream(record.stream as MatriculationStream, subjects, toRows(record, subjects, lang))
                    : toRows(record, subjects, lang),
              }}
              status={record?.status ?? 'none'}
            />
          </section>
          <div className="flex flex-col gap-4">
            <aside className="flex flex-col gap-2 rounded-[18px] bg-blue p-5">
              <p className="text-lg font-semibold">{h.sideTitle}</p>
              <p className="text-sm">{h.sideBody[levelKey]}</p>
              <p className="text-xs text-muted">{h.sideNote}</p>
            </aside>
            <RecordHistory locale={lang} t={t.history} records={history} currentId={record?.id ?? null} />
          </div>
        </div>
      </>
    );
  }

  // ── School grades, SPM targets, actual SPM, or the basic SPM part of a higher level ──
  const form = recordFormFor(level);
  const years = examYearsFor(form, thisYear, formYear);
  const tabs = formTabsFor(form, formYear, thisYear);
  const wantedYear = Number(param('tahun'));
  // Form 1–5 results are kept per form (year): the year in the address, else the current form (this year).
  const schoolYear = form.kind === 'school' || form.kind === 'target' ? (years.find((y) => y === wantedYear) ?? thisYear) : null;
  const tab = tabs.find((x) => x.year === schoolYear);
  // An earlier form's tab is optional: fill it if you have those grades; saved ones stay as history.
  const earlierForm = tab && tab.year !== thisYear ? tab.form : null;
  const loaded = await loadRecord(token, form.qualification, form.kind, schoolYear);
  if (!loaded.ok) return <LoadError text={t.loadError} />;
  const record = loaded.record;
  const subjects = subjectOptions(reference, form.qualification, lang);

  return (
    <>
      <Heading eyebrow={`${t.eyebrow} · ${levelTitle}`} title={t.titles[form.variant]} intro={t.intros[form.variant]} />
      {choices.length > 0 && <SectionTabs lang={lang} dict={dict} current="spm" />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section data-reveal className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
          {schoolYear !== null && (
            <nav aria-label={t.yearTabs} className="flex flex-wrap gap-2">
              {tabs.map((item) => (
                <Link
                  key={item.year}
                  href={`/${lang}/dokumen?tahun=${item.year}`}
                  aria-current={item.year === schoolYear ? 'page' : undefined}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${item.year === schoolYear ? 'bg-navy text-white' : 'bg-bg hover:bg-blue'}`}
                >
                  {format(t.schoolTab, item)}
                </Link>
              ))}
            </nav>
          )}
          {earlierForm !== null && <p className="rounded-[10px] bg-blue px-4 py-3 text-[13px]">{format(t.earlierFormHint, { form: earlierForm })}</p>}
          <SubjectTable
            // A different form (level or year) starts from its own saved rows; saving keeps the form (and its notice).
            key={`${form.variant}-${schoolYear ?? ''}`}
            locale={lang}
            variant={form.variant}
            t={t}
            subjects={subjects}
            grades={gradesFor(form.qualification)}
            years={years}
            fixedYear={schoolYear ?? undefined}
            fixedForm={tab?.form}
            initialYear={record?.examYear ?? null}
            initialRows={toRows(record, subjects, lang)}
            status={record?.status ?? 'none'}
          />
        </section>
        <div className="flex flex-col gap-4">
          <aside className="hidden flex-col gap-3 rounded-[18px] bg-blue p-6 lg:flex">
            <Image src={SIDE_IMAGE[form.variant]} alt="" width={180} height={180} loading="eager" className="size-[180px] object-contain" />
            <p className="text-lg font-semibold">{t.sideTitle[form.variant]}</p>
            <p className="text-sm text-muted">{t.sideBody[form.variant]}</p>
          </aside>
          <RecordHistory locale={lang} t={t.history} records={history} currentId={record?.id ?? null} />
        </div>
      </div>
    </>
  );
}

function Heading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return (
    <header className="flex flex-col gap-3">
      <p className="text-xs font-semibold tracking-wide text-muted">{eyebrow}</p>
      <h1 className="text-[32px] font-bold leading-tight lg:text-[44px]">{title}</h1>
      <p className="text-[15px] text-muted">{intro}</p>
    </header>
  );
}

/** "Qualification" | "Basic SPM" for students after pre-university or diploma. */
function SectionTabs({ lang, dict, current, spmMissing }: { lang: Locale; dict: Dictionary; current: 'results' | 'spm'; spmMissing?: boolean }) {
  const tabs = [
    { key: 'results', href: `/${lang}/dokumen`, label: dict.higher.sections.results },
    { key: 'spm', href: `/${lang}/dokumen?bahagian=spm`, label: dict.higher.sections.spm },
  ] as const;
  const nav = (
    <nav aria-label={dict.higher.sectionsLabel} className="flex gap-1 self-start rounded-[12px] bg-white p-1">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === current ? 'page' : undefined}
          className={`rounded-[9px] px-4 py-2 text-sm font-semibold ${tab.key === current ? 'bg-navy text-white' : 'hover:bg-bg'}`}
        >
          {tab.label}
          {tab.key === 'spm' && spmMissing && <span aria-hidden className="ml-1.5 inline-block size-2 rounded-full bg-[#d98a00] align-middle" />}
        </Link>
      ))}
    </nav>
  );
  if (!spmMissing) return nav;
  // Most programmes also check basic SPM grades, so say plainly when they are not filled in yet.
  return (
    <div className="flex flex-col gap-3">
      {nav}
      <div role="status" className="flex flex-col gap-3 rounded-[16px] bg-cream p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          <span className="font-semibold">{dict.higher.spmMissing.title}</span> {dict.higher.spmMissing.body}
        </p>
        <Link href={`/${lang}/dokumen?bahagian=spm`} className="shrink-0 self-start rounded-[10px] bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 sm:self-center">
          {dict.higher.spmMissing.action}
        </Link>
      </div>
    </div>
  );
}

function LoadError({ text }: { text: string }) {
  return (
    <p role="alert" className="rounded-[18px] border border-line bg-white p-6 text-sm">
      {text}
    </p>
  );
}
