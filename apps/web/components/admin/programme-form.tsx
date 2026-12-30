'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { MAX_CAMPUSES, StudyModes } from '@edulaunch/contracts';
import { createProgramme, lookupEpanduanProgramme, updateProgramme, type AdminFormState } from '@/lib/admin/actions';
import type { PendingDetails, ProgrammeText, TextKind } from '@/lib/admin/api';
import { suggestText } from '@/lib/admin/programme-text-actions';
import { EntryRoutes } from '@edulaunch/contracts';
import { differencesFromEpanduan, draftFromFound, entryRoutesFromFound, type EpanduanFormField } from '@/lib/admin/epanduan-import';
import { readMerit } from '@/lib/admin/merit-input';
import { averageGroup } from '@/lib/merit/compare';
import { routesForLevel } from '@/lib/admin/routes-for-level';
import { STUDY_LEVEL_OPTIONS } from '@/lib/catalogue/presentation';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { FormAlert, TextField } from '@/components/auth/fields';
import { Dropdown, type DropdownOption } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { BlankNote, IgnoredBlanks, useIgnoredBlanks } from './blank-fields';
import { AdminIcon } from './icons';
import { StepList, Stepper } from './stepper';
import { Callout, IconText, buttonClass, fieldClass, focusRing } from './ui';
import { FromField } from './from-field';
import { InfoTip } from '@/components/ui/info-tip';

/** An NEC field as a dropdown option, with the broad EduLaunch field it suggests. */
export type NecOption = DropdownOption & { fieldId: string | null };

interface ProgrammeFormProps {
  locale: Locale;
  t: Dictionary['admin'];
  levels: Dictionary['levels'];
  noMatches: string;
  institutions: DropdownOption[];
  fields: DropdownOption[];
  necFields: NecOption[];
  /**
   * new: a new programme. draft: a programme never published (institution and level may still change).
   * change: a published programme; the saved values become a change that waits to be published.
   */
  mode: 'new' | 'draft' | 'change';
  /** The values to start from: the draft, or the pending change (else the published details). */
  values?: PendingDetails & { id: string };
  /** A new programme started from an institution's page: that institution is chosen already. */
  initialInstitutionId?: string;
  /** A new programme started from something found (a prospectus PDF line): name, level, duration and source. */
  prefill?: { name?: string; studyLevel?: string; durationSemesters?: number; sourceUrl?: string };
  /** Entry routes (with the ePanduan category each came from) and the newest average merit, kept outside `values`. */
  admission?: { entryRouteRows: RouteRow[]; averageMerit: { intakeYear: number; value: number } | null };
  /** Names of the entry routes ("Lepasan STPM"). */
  routeNames: Record<string, string>;
  cancelHref: string;
  /** The field to start at (a key of STEP_OF): its step is open and the field is in focus. */
  openAt?: string;
  /** The programme's texts with their other language (edit page); a new programme starts with none. */
  texts?: ProgrammeText[];
  /** The form's words in the site's other language, shown when the admin switches the form to it (BM | EN). */
  inOther?: FormWords;
}

/** Everything the form says, in one language: labels, levels, routes, and the names in its lists. */
export type FormWords = Pick<ProgrammeFormProps, 't' | 'levels' | 'noMatches' | 'fields' | 'necFields' | 'routeNames'>;

type RouteRow = { entryRoute: string; sourceCategory: string | null };

/** What ePanduan gives for this programme, in the form's terms. */
interface FromEpanduan {
  year: number | null;
  sourceUrl: string | null;
  values: Record<EpanduanFormField, unknown>;
  routes: RouteRow[];
  merit: number | null;
}

const URL_PATTERN = /^https?:\/\/\S+$/;
const OWN_PARTS = new Set(['name', 'career', 'fees', 'note']);
const CODE = { ms: 'BM', en: 'EN' } as const;
const FLAGS = ['hasInterview', 'bumiputeraOnly', 'isStem', 'isTvet', 'jointDegree', 'feeder'] as const;
type Flag = (typeof FLAGS)[number];
/** The step each field is on. */
const STEP_OF: Record<string, number> = {
  studyLevel: 0,
  institutionId: 0,
  name: 0,
  programCode: 0,
  internalCode: 0,
  faculty: 0,
  necCode: 1,
  durationSemesters: 1,
  studyMode: 1,
  campuses: 1,
  fieldIds: 1,
  merit: 2,
  averageMerit: 2,
  meritYear: 2,
  careers: 3,
  fees: 3,
  note: 3,
  sourceUrl: 3,
};

/**
 * The programme form, in the order JPT ePanduan shows a programme: the programme (level, institution, code, name),
 * its study (NEC field, duration, mode, campuses), admission flags, and more details (careers, fees, note, source).
 * With a programme code, "fill from ePanduan" fills every step from the last ePanduan reading, for the admin to
 * check; without one (a private college, a programme not on ePanduan) everything is typed in the same fields.
 */
export function ProgrammeForm(props: ProgrammeFormProps) {
  const { locale, institutions, mode, values, initialInstitutionId, prefill, admission, cancelHref, openAt, texts = [], inOther } = props;
  // The form's texts (name, careers, fees, note) in both languages. The language they are written in is the
  // official one (BM nearly always; a programme written in English is edited in English; a new one in the site's
  // language); the other side is the same form, with each text's translation to write, or to fill automatically.
  const [official] = useState<Locale>(() => {
    const own = texts.filter((x) => OWN_PARTS.has(x.part));
    return own.length ? (own.filter((x) => x.sourceLanguage === 'en').length * 2 > own.length ? 'en' : 'ms') : locale;
  });
  const otherLang: Locale = official === 'ms' ? 'en' : 'ms';
  const [shownLang, setShownLang] = useState<Locale>(official);
  const otherSide = shownLang !== official;
  // The whole form reads in the language shown: switching to EN turns every label, step and list into English.
  const { t, levels, noMatches, fields, necFields, routeNames } = shownLang !== locale && inOther ? inOther : props;
  const f = t.programmeForm;
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(mode === 'new' ? createProgramme : updateProgramme, {});
  const [institutionId, setInstitutionId] = useState(values?.institutionId ?? initialInstitutionId ?? '');
  const [level, setLevel] = useState<string>(values?.studyLevel ?? prefill?.studyLevel ?? '');
  const [necCode, setNecCode] = useState(values?.necCode ?? '');
  const [studyMode, setStudyMode] = useState<string>(values?.studyMode ?? '');
  const [fieldIds, setFieldIds] = useState<string[]>(values?.fieldIds ?? []);
  const [duration, setDuration] = useState(values?.durationSemesters ? String(values.durationSemesters) : prefill?.durationSemesters ? String(prefill.durationSemesters) : '');
  const [upu, setUpu] = useState(values?.programCode ?? '');
  const [source, setSource] = useState(values?.sourceUrl ?? prefill?.sourceUrl ?? '');
  const [name, setName] = useState(values?.name ?? prefill?.name ?? '');
  const [campuses, setCampuses] = useState<string[]>(values?.campuses ?? []);
  const [careers, setCareers] = useState<string[]>(values?.careers ?? []);
  const [fees, setFees] = useState(values?.fees ?? '');
  const [note, setNote] = useState(values?.note ?? '');
  const [flags, setFlags] = useState<Record<Flag, boolean>>(() => Object.fromEntries(FLAGS.map((k) => [k, values?.[k] ?? false])) as Record<Flag, boolean>);
  const [internalCode, setInternalCode] = useState(values?.internalCode ?? '');
  const [faculty, setFaculty] = useState(values?.faculty ?? '');
  const [routeRows, setRouteRows] = useState<RouteRow[]>(admission?.entryRouteRows ?? []);
  const [merit, setMerit] = useState(admission?.averageMerit ? String(admission.averageMerit.value) : '');
  const [meritYear, setMeritYear] = useState(admission?.averageMerit ? String(admission.averageMerit.intakeYear) : '');
  const [epanduan, setEpanduan] = useState<FromEpanduan | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState(() => (openAt && Object.hasOwn(STEP_OF, openAt) ? STEP_OF[openAt]! : 0));
  /** Problems found before moving to the next step, by field name, as keys of `f.errors`. */
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState(false);
  const [filling, startFill] = useTransition();
  const [fillNote, setFillNote] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  // What the form held when it opened, to tell whether leaving would lose anything.
  const initial = useRef<string | null>(null);
  const snapshot = () => (formRef.current ? JSON.stringify([...new FormData(formRef.current).entries()]) : '');
  useEffect(() => {
    initial.current = snapshot();
    // The keys of STEP_OF are plain words, so an address cannot reach anything else on the page.
    const field = openAt && Object.hasOwn(STEP_OF, openAt) ? formRef.current?.querySelector<HTMLElement>(`[data-field="${openAt}"]`) : null;
    if (!field) return;
    field.scrollIntoView({ block: 'center' });
    field.querySelector<HTMLElement>('input, textarea, [role="combobox"]')?.focus({ preventScroll: true });
    // Only when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canPlace = mode !== 'change';
  // After Form 3: a school package has a name, duration and fields only; one placed at an institution (a Kolej
  // Vokasional course) has the other details too. Neither has a programme code, an NEC field or an average merit.
  const afterForm3 = level === 'form4_stream';
  const isStream = afterForm3 && !institutionId;
  const fieldError = (field: string) => {
    // A problem found on this step goes as soon as the field is put right.
    const key = (stepErrors[field] ? problemsIn(step)[field] : state.fieldErrors?.[field]) as keyof typeof f.errors | undefined;
    return key && !pending ? f.errors[key] : undefined;
  };

  // In ePanduan's order: programme, study, admission, more details (a Form 4 stream has the first two only).
  const steps = isStream ? [f.sections.identity, f.sections.academic] : [f.sections.identity, f.sections.academic, f.sections.admission, f.sections.more];
  const stepKeys = (['identity', 'academic', 'admission', 'more'] as const).slice(0, steps.length);
  // What each text reads in the other language. Name, fees and note keep their own (the admin may write the other
  // language first, then translate it back); a career's follows that career.
  const [known] = useState(() => new Map(texts.filter((x) => OWN_PARTS.has(x.part) && x.translated && x.status !== 'rejected').map((x) => [x.source, x.translated!])));
  const knownOf = (text: string) => known.get(text.trim()) ?? '';
  const [otherName, setOtherName] = useState(() => knownOf(name));
  const [otherFees, setOtherFees] = useState(() => knownOf(fees));
  const [otherNote, setOtherNote] = useState(() => knownOf(note));
  const [otherCareers, setOtherCareers] = useState<Map<string, string>>(() => new Map());
  const [busyOther, setBusyOther] = useState<Set<string>>(() => new Set());
  const [failedOther, setFailedOther] = useState<Set<string>>(() => new Set());
  type Slot = { key: string; kind: TextKind; field: 'name' | 'career' | 'fees' | 'note'; source: string; other: string; setOther: (v: string) => void; setSource?: (v: string) => void };
  /** Every text of the form, with its wording in both languages. */
  const slots: Slot[] = [
    { key: 'name', kind: 'programme_name', field: 'name', source: name.trim(), other: otherName, setOther: setOtherName, setSource: setName },
    ...(isStream
      ? []
      : [
          ...careers.map((c): Slot => ({ key: `career:${c}`, kind: 'career', field: 'career', source: c, other: otherCareers.get(c) ?? knownOf(c), setOther: (v) => setOtherCareers((m) => new Map(m).set(c, v)) })),
          { key: 'fees', kind: 'detail', field: 'fees', source: fees.trim(), other: otherFees, setOther: setOtherFees, setSource: setFees } satisfies Slot,
          { key: 'note', kind: 'detail', field: 'note', source: note.trim(), other: otherNote, setOther: setOtherNote, setSource: setNote } satisfies Slot,
        ]),
  ];
  const slotOf = (key: string) => slots.find((x) => x.key === key)!;
  const ownTexts = slots.filter((x) => x.source);
  const missingOther = ownTexts.filter((x) => !x.other.trim());
  /** Written in the other language only: the official side can be filled from them. */
  const missingOfficial = slots.filter((x) => !x.source && x.other.trim() && x.setSource);
  const mark = (key: string, on: boolean, set: typeof setBusyOther) => set((b) => (on ? new Set(b).add(key) : new Set([...b].filter((y) => y !== key))));
  /**
   * Asks the model for each text in the other language, one after another, and fills what comes back for the admin
   * to check. `back` goes the other way: from what the admin wrote in the other language into the official one.
   */
  const translateTexts = async (items: Slot[], back = false) => {
    for (const x of items) {
      const text = back ? x.other.trim() : x.source;
      if (!text) continue;
      mark(x.key, true, setBusyOther);
      mark(x.key, false, setFailedOther);
      const out = await suggestText(locale, x.kind, text, back ? otherLang : official).catch(() => ({ ok: false, translated: null }));
      mark(x.key, false, setBusyOther);
      if (!out.translated) mark(x.key, true, setFailedOther);
      else if (back) x.setSource?.(out.translated);
      else x.setOther(out.translated);
    }
  };
  const translatingAll = busyOther.size > 0;
  /** Both languages of each text the admin wrote or checked, sent with the form. */
  const keptOther = ownTexts
    .filter((x) => x.other.trim() && x.other.trim() !== knownOf(x.source))
    .map((x) => ({ kind: x.kind, source: x.source, sourceLanguage: official, translated: x.other.trim() }));
  // Saving with texts that have no other language asks once whether to translate them first.
  const [askTranslate, setAskTranslate] = useState(false);
  const askedTranslate = useRef(false);
  const submitter = useRef<HTMLElement | null>(null);
  const translateThenCheck = () => {
    askedTranslate.current = true;
    setAskTranslate(false);
    setShownLang(otherLang);
    setStep(missingOther.some((x) => x.field === 'name') ? 0 : steps.length - 1);
    void translateTexts(missingOther);
  };
  const saveAnyway = () => {
    askedTranslate.current = true;
    setAskTranslate(false);
    formRef.current?.requestSubmit(submitter.current ?? undefined);
  };
  const last = step >= steps.length - 1;

  /** The same checks as the server, for the fields of one step, so the admin fixes them before moving on. */
  const problemsIn = (n: number): Record<string, string> => {
    const found: Record<string, string> = {};
    if (n === 0) {
      if (canPlace && !level) found.studyLevel = 'levelRequired';
      if (canPlace && !afterForm3 && !institutionId) found.institutionId = 'institutionRequired';
      if (name.trim().length < 3 || name.trim().length > 160) found.name = 'nameRequired';
      // Required, with no fixed format yet (the official guideline for these codes is still being checked).
      if (!afterForm3 && !upu.trim()) found.programCode = 'upuRequired';
    }
    if (n === 1 && duration && (Number(duration) < 1 || Number(duration) > 16)) found.durationSemesters = 'durationInvalid';
    if (n === 2 && !afterForm3) Object.assign(found, readMerit(merit, meritYear).errors);
    if (n === 3 && source.trim() && !URL_PATTERN.test(source.trim())) found.sourceUrl = 'sourceInvalid';
    return found;
  };
  const goTo = (target: number) => {
    // Forward only past steps without problems; back is always allowed.
    for (let n = step; n < target; n++) {
      const found = problemsIn(n);
      if (Object.keys(found).length) {
        setStepErrors(found);
        setStep(n);
        // The required fields are on the official side; show it so the problem is in view.
        setShownLang(official);
        return;
      }
    }
    setStepErrors({});
    setStep(target);
  };

  /**
   * Only the last step sends the form. On earlier steps Enter (or any other submit) moves to the next step instead,
   * so nothing is saved before the admin has seen every step.
   */
  const submit = (e: FormEvent<HTMLFormElement>) => {
    if (!last) {
      e.preventDefault();
      goTo(step + 1);
      return;
    }
    // The earlier steps are checked again before the form is sent.
    const firstProblem = steps.map((_, n) => n).find((n) => Object.keys(problemsIn(n)).length);
    if (firstProblem !== undefined) {
      e.preventDefault();
      setStepErrors(problemsIn(firstProblem));
      setStep(firstProblem);
      setShownLang(official);
      return;
    }
    if (!askedTranslate.current && missingOther.length && !translatingAll) {
      e.preventDefault();
      submitter.current = (e.nativeEvent as SubmitEvent).submitter;
      setAskTranslate(true);
      return;
    }
    onSubmit(e);
  };
  const [publishing, setPublishing] = useState(false);
  /** Cancel asks first only when something was typed or chosen. */
  const cancel = () => {
    if (initial.current !== null && snapshot() !== initial.current) setLeaving(true);
    else router.push(cancelHref);
  };

  // A refusal from the server opens the step that holds the first problem.
  const [seenErrors, setSeenErrors] = useState(state.fieldErrors);
  if (state.fieldErrors !== seenErrors) {
    setSeenErrors(state.fieldErrors);
    const withProblems = Object.keys(state.fieldErrors ?? {}).map((k) => STEP_OF[k] ?? 0);
    if (withProblems.length) setStep(Math.min(...withProblems));
  }
  // Checked on leaving the field, before the form is sent.
  const upuError = touched.programCode && !upu.trim() ? f.errors.upuRequired : fieldError('programCode');
  const sourceError = touched.sourceUrl && source.trim() && !URL_PATTERN.test(source.trim()) ? f.errors.sourceInvalid : fieldError('sourceUrl');
  const semesters = Number(duration);
  const durationHint = Number.isInteger(semesters) && semesters > 0 ? format(f.yearsHint, { years: semesters / 2 }) : f.durationHint;
  const placeholders: Record<string, string> = f.durationPlaceholders;

  const fieldLabel = (id: string) => fields.find((o) => o.value === id)?.label ?? id;
  const suggestField = (code: string, current: string[]) => {
    // The NEC code suggests the broad field used for recommendations; the admin can still change it.
    const suggested = necFields.find((n) => n.value === code)?.fieldId;
    return suggested && !current.includes(suggested) && current.length < 10 ? [...current, suggested] : current;
  };
  const chooseNec = (code: string) => {
    setNecCode(code);
    setFieldIds(suggestField(code, fieldIds));
  };

  const necMap = new Map(necFields.map((n) => [n.value, n.fieldId]));
  /** The last ePanduan reading of this code, in the form's terms; null when ePanduan does not have it. */
  const read = async (): Promise<{ status: 'found'; data: FromEpanduan; institutionId: string | null; level: string | null } | { status: 'not_found' | 'unavailable' }> => {
    const result = await lookupEpanduanProgramme(locale, upu);
    if (result.status !== 'found') return result;
    const found = result.programme;
    const draft = draftFromFound({ ...found, level: found.level ?? (level as never) }, necMap);
    const data: FromEpanduan = {
      year: found.year,
      sourceUrl: draft.sourceUrl,
      values: { ...Object.fromEntries(FLAGS.map((k) => [k, draft[k]])), name: draft.name, durationSemesters: draft.durationSemesters, necCode: draft.necCode, studyMode: draft.studyMode, campuses: draft.campuses, careers: draft.careers, fees: draft.fees, note: draft.note } as Record<EpanduanFormField, unknown>,
      routes: entryRoutesFromFound(found),
      merit: found.merit,
    };
    return { status: 'found', data, institutionId: result.institutionId, level: found.level };
  };
  // An existing programme with a code is compared with ePanduan when the form opens, so differences show by each field.
  useEffect(() => {
    if (mode === 'new' || !values?.programCode) return;
    let live = true;
    read().then((r) => live && r.status === 'found' && setEpanduan(r.data)).catch(() => null);
    return () => {
      live = false;
    };
    // Once, for the stored code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Takes ePanduan's value for one field. */
  const use = (field: EpanduanFormField | 'routes' | 'merit', data = epanduan) => {
    if (!data) return;
    const v = data.values;
    switch (field) {
      case 'name':
        return setName(String(v.name));
      case 'durationSemesters':
        return v.durationSemesters && setDuration(String(v.durationSemesters));
      case 'necCode':
        if (!v.necCode) return;
        setNecCode(String(v.necCode));
        return setFieldIds((ids) => suggestField(String(v.necCode), ids));
      case 'studyMode':
        return v.studyMode && setStudyMode(String(v.studyMode));
      case 'campuses':
        return setCampuses(v.campuses as string[]);
      case 'careers':
        return setCareers(v.careers as string[]);
      case 'fees':
        return setFees(String(v.fees ?? ''));
      case 'note':
        return setNote(String(v.note ?? ''));
      case 'routes':
        return data.routes.length && setRouteRows(data.routes);
      case 'merit':
        if (data.merit === null) return;
        setMerit(String(data.merit));
        return data.year && setMeritYear(String(data.year));
      default:
        return setFlags((x) => ({ ...x, [field]: Boolean(v[field]) }));
    }
  };

  /** Fills every step from the last ePanduan reading of this code; what ePanduan does not give is left as it is. */
  const fill = () => {
    if (!upu.trim()) {
      setFillNote({ tone: 'warn', text: f.fill.needCode });
      return;
    }
    startFill(async () => {
      const result = await read();
      if (result.status !== 'found') {
        setFillNote({ tone: 'warn', text: result.status === 'unavailable' ? f.fill.unavailable : f.fill.notFound });
        return;
      }
      if (canPlace && result.level) setLevel(result.level);
      if (canPlace && result.institutionId && !institutionId) setInstitutionId(result.institutionId);
      for (const field of [...(Object.keys(result.data.values) as EpanduanFormField[]), 'routes', 'merit'] as const) use(field, result.data);
      if (result.data.sourceUrl) setSource(result.data.sourceUrl);
      setEpanduan(result.data);
      setStepErrors({});
      setFillNote({ tone: 'ok', text: result.data.year ? format(f.fill.done, { year: result.data.year }) : f.fill.doneNoYear });
    });
  };

  // Where the form differs from ePanduan (shown by each field, and counted at the top).
  const current: Record<EpanduanFormField, unknown> = {
    ...flags,
    name,
    durationSemesters: duration ? Number(duration) : null,
    necCode: necCode || null,
    studyMode: studyMode || null,
    campuses,
    careers,
    fees: fees || null,
    note: note || null,
  };
  /** A route switched on again keeps the candidate categories it had (its requirements are kept by category). */
  const rowsOf = (route: string): RouteRow[] => {
    const known = [admission?.entryRouteRows, epanduan?.routes].map((rows) => rows?.filter((r) => r.entryRoute === route) ?? []).find((rows) => rows.length);
    return known ?? [{ entryRoute: route, sourceCategory: null }];
  };
  const routeKey = (rows: RouteRow[]) => [...new Set(rows.map((r) => r.entryRoute))].sort().join(',');
  const differs = new Set<EpanduanFormField | 'routes' | 'merit'>(epanduan ? differencesFromEpanduan(current, epanduan.values) : []);
  if (epanduan?.routes.length && routeKey(epanduan.routes) !== routeKey(routeRows)) differs.add('routes');
  if (epanduan?.merit !== null && epanduan?.merit !== undefined && (Number(merit) !== epanduan.merit || (epanduan.year !== null && Number(meritYear) !== epanduan.year))) differs.add('merit');
  const fieldName: Record<EpanduanFormField | 'routes' | 'merit', string> = {
    name: f.name,
    durationSemesters: f.duration,
    necCode: f.nec,
    studyMode: f.studyMode,
    campuses: f.campuses,
    hasInterview: f.interview,
    bumiputeraOnly: f.bumiputera,
    isStem: f.stem,
    isTvet: f.tvet,
    jointDegree: f.jointDegree,
    feeder: f.feeder,
    careers: f.careers,
    fees: f.fees,
    note: f.note,
    routes: f.entryRoutes,
    merit: f.merit,
  };
  /** ePanduan's value for one field, as words. */
  const shown = (field: EpanduanFormField | 'routes' | 'merit'): string => {
    if (!epanduan) return '';
    if (field === 'routes') return [...new Set(epanduan.routes.map((r) => routeNames[r.entryRoute] ?? r.entryRoute))].join(', ');
    if (field === 'merit') return `${epanduan.merit}${epanduan.year ? ` (${epanduan.year})` : ''}`;
    const v = epanduan.values[field];
    if (typeof v === 'boolean') return v ? t.programme.values.yes : t.programme.values.no;
    if (Array.isArray(v)) return v.join(field === 'campuses' ? '; ' : ', ');
    if (field === 'studyMode' && v) return f.studyModes[v as keyof typeof f.studyModes];
    if (field === 'necCode' && v) return necFields.find((n) => n.value === v)?.label ?? String(v);
    return String(v ?? '');
  };
  const hint = (field: EpanduanFormField | 'routes' | 'merit') =>
    differs.has(field) ? <EpanduanHint label={f.fill.differs} value={shown(field)} use={f.fill.use} onUse={() => use(field)} /> : null;

  /** One text's other side: its translation, a button to fill it, and the official wording under it to check against. */
  const otherProps = (key: string) => {
    const x = slotOf(key);
    return {
      source: x.source,
      value: x.other,
      onChange: (v: string) => {
        x.setOther(v);
        mark(key, false, setFailedOther);
      },
      onTranslate: () => void translateTexts([x]),
      busy: busyOther.has(key),
      failed: failedOther.has(key),
      code: CODE[official],
      t: f.translate,
    };
  };
  /** Under an official field: fill it from what was written in the other language. */
  const backButton = (key: string) => {
    const x = slotOf(key);
    if (!x.other.trim()) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void translateTexts([x], true)} disabled={busyOther.has(key)} className={`${buttonClass('ghost', 'sm')} -ml-2`}>
          <IconText icon="sparkle" busy={busyOther.has(key)}>
            {format(f.translate.from, { lang: CODE[otherLang] })}
          </IconText>
        </button>
        {failedOther.has(key) && <span className="text-[13px] text-warn-ink">{f.translate.failed}</span>}
      </div>
    );
  };

  // Empty fields of an existing programme are marked until filled or ignored; on a new one everything is still empty.
  const { ignored, ignore } = useIgnoredBlanks(values?.id ?? 'new');
  const emptyIn: string[][] = !values
    ? []
    : [
        isStream ? [] : [!internalCode.trim() && 'internalCode', !afterForm3 && !faculty.trim() && 'faculty'],
        [!duration && 'durationSemesters', !fieldIds.length && 'fieldIds', ...(isStream ? [] : [!afterForm3 && !necCode && 'necCode', !afterForm3 && !studyMode && 'studyMode', !campuses.length && 'campuses'])],
        // As on the programme page: only routes that have an average merit can be missing one.
        afterForm3 ? [] : [!merit && !!averageGroup(routeRows.map((x) => x.entryRoute)) && 'merit'],
        isStream ? [] : [!careers.length && 'careers', !fees.trim() && 'fees', !note.trim() && 'note', !source.trim() && 'sourceUrl'],
      ].map((x) => x.filter((k): k is string => !!k));
  const isBlank = (field: string) => emptyIn.some((x) => x.includes(field)) && !ignored.has(field);
  /** What a field needs to be marked while it is empty (see Markable). */
  const markOf = (field: string, label: string) => ({ field, blank: isBlank(field), label, onIgnore: () => ignore(field), t: t.programme.blank });

  return (
    <form ref={formRef} onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[288px_minmax(0,1fr)]" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <FromField />
      {values && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="translations" value={JSON.stringify(keptOther)} />
      {canPlace && <input type="hidden" name="studyLevel" value={level} />}
      {canPlace && <input type="hidden" name="institutionId" value={institutionId} />}
      <input type="hidden" name="necCode" value={afterForm3 ? '' : necCode} />
      <input type="hidden" name="studyMode" value={isStream ? '' : studyMode} />
      {fieldIds.map((id) => (
        <input key={id} type="hidden" name="fieldIds" value={id} />
      ))}
      {!isStream && (
        <>
          {campuses.map((c) => (
            <input key={`campus-${c}`} type="hidden" name="campuses" value={c} />
          ))}
          {careers.map((c) => (
            <input key={`career-${c}`} type="hidden" name="careers" value={c} />
          ))}
          {FLAGS.filter((k) => flags[k]).map((k) => (
            <input key={k} type="hidden" name={k} value="on" />
          ))}
          {/* Entry routes and merit are saved with the programme (they apply at once, like an import). */}
          <input type="hidden" name="admission" value="1" />
          {routeRows.map((r) => (
            <input key={`${r.entryRoute}|${r.sourceCategory ?? ''}`} type="hidden" name="entryRouteRows" value={`${r.entryRoute}|${r.sourceCategory ?? ''}`} />
          ))}
          <input type="hidden" name="averageMerit" value={afterForm3 ? '' : merit} />
          <input type="hidden" name="meritYear" value={afterForm3 ? '' : meritYear} />
        </>
      )}
      {/* The steps down the side (a row of numbers on a phone), and the text language under them. */}
      <aside className="flex min-w-0 flex-col gap-3 rounded-[14px] border border-line bg-white p-3 lg:sticky lg:top-6">
        <div className="px-1 py-1 lg:hidden">
          <Stepper labels={steps} step={step} onStep={goTo} />
        </div>
        <div className="max-lg:hidden">
          <StepList labels={steps} hints={stepKeys.map((k) => f.stepShort[k])} step={step} onStep={goTo} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-2.5 pb-1 pt-3 lg:flex-col lg:items-start">
          <p className="text-[12px] font-semibold text-muted">{f.language}</p>
          <div role="group" aria-label={f.language} className="inline-flex rounded-[10px] border border-line bg-white p-1">
            {([official, otherLang] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={shownLang === l}
                onClick={() => setShownLang(l)}
                className={`inline-flex h-9 min-w-14 items-center justify-center gap-1.5 rounded-[7px] px-3.5 text-sm font-semibold transition-colors duration-150 ${focusRing} ${shownLang === l ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`}
              >
                {CODE[l]}
                {l === otherLang && missingOther.length > 0 && <span className="min-w-5 rounded-full bg-yellow px-1.5 text-center text-[12px] leading-5 tabular-nums text-navy">{missingOther.length}</span>}
              </button>
            ))}
          </div>
          {/* The note is for the roomy side panel; on a phone the switch alone keeps the top short. */}
          <p className="text-[13px] text-muted max-lg:hidden">{otherSide ? format(f.translate.checkNote, { lang: CODE[official] }) : f.translate.officialNote}</p>
          {!otherSide && missingOfficial.length > 0 && (
            <button type="button" onClick={() => void translateTexts(missingOfficial, true)} disabled={translatingAll} className={buttonClass('secondary', 'sm')}>
              <IconText icon="sparkle" busy={translatingAll}>
                {format(f.translate.allFrom, { lang: CODE[otherLang], n: missingOfficial.length })}
              </IconText>
            </button>
          )}
          {otherSide && missingOther.length > 0 && (
            <button type="button" onClick={() => void translateTexts(missingOther)} disabled={translatingAll} className={buttonClass('secondary', 'sm')}>
              <IconText icon="sparkle" busy={translatingAll}>
                {format(f.translate.all, { n: missingOther.length })}
              </IconText>
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col rounded-[14px] border border-line bg-white">
      <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-1">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">{format(f.stepOf, { n: step + 1, total: steps.length })}</p>
        <h2 className="text-[22px] font-bold leading-tight text-navy">{steps[step]}</h2>
      </header>
      <FormAlert>{!pending && state.error ? t.errors[state.error] : undefined}</FormAlert>

      {/* Every step stays in the page (hidden), so the whole form is sent at the end. */}
      <Section hidden={step !== 0}>
        {!afterForm3 && (
          <div className="flex flex-col gap-3 rounded-[14px] bg-info-soft/60 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <div data-field="programCode" className="min-w-0 flex-1">
                <TextField
                  name="programCode"
                  label={f.programCode}
                  mark
                  placeholder={f.upuPlaceholder}
                  value={upu}
                  onChange={(e) => {
                    setUpu(e.target.value.toUpperCase());
                    setFillNote(null);
                  }}
                  onBlur={() => setTouched({ ...touched, programCode: true })}
                  maxLength={30}
                  info={f.info.programCode}
                  error={upuError}
                />
              </div>
              <button type="button" onClick={fill} disabled={filling} className={`${buttonClass('primary')} sm:mt-[28px] sm:h-[52px] lg:h-[52px]`}>
                <IconText icon="sparkle" busy={filling}>
                  {f.fill.button}
                </IconText>
              </button>
            </div>
            {fillNote && (
              <Callout tone={fillNote.tone} role="status">
                {fillNote.text}
              </Callout>
            )}
            {!fillNote && differs.size > 0 && (
              <Callout
                tone="warn"
                role="status"
                action={
                  <button type="button" onClick={fill} disabled={filling} className={buttonClass('secondary', 'sm')}>
                    <IconText icon="sparkle" busy={filling}>
                      {f.fill.useAll}
                    </IconText>
                  </button>
                }
              >
                {format(f.fill.summary, { count: differs.size, year: epanduan?.year ?? '' })} <span className="font-semibold">{[...differs].map((k) => fieldName[k]).join(', ')}</span>
              </Callout>
            )}
          </div>
        )}
        {canPlace ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Dropdown
                label={f.level}
                mark
                value={level}
                onChange={setLevel}
                options={STUDY_LEVEL_OPTIONS.concat('stpm').map((l) => ({ value: l, label: levels[l] }))}
                placeholder={f.levelPlaceholder}
                noMatchesLabel={noMatches}
                searchable={false}
                invalid={!!fieldError('studyLevel')}
              />
              {fieldError('studyLevel') && <p className="text-[13px] text-bad-ink">{fieldError('studyLevel')}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <Dropdown
                label={f.institution}
                mark={!afterForm3}
                value={institutionId}
                onChange={setInstitutionId}
                options={afterForm3 && institutionId ? [{ value: '', label: f.noInstitutionOption }, ...institutions] : institutions}
                placeholder={f.institutionPlaceholder}
                noMatchesLabel={noMatches}
                invalid={!!fieldError('institutionId')}
                info={afterForm3 ? f.institutionAfterForm3 : f.noInstitution}
              />
              {fieldError('institutionId') && <p className="text-[13px] text-bad-ink">{fieldError('institutionId')}</p>}
            </div>
          </div>
        ) : (
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label={f.institution} value={institutions.find((i) => i.value === values?.institutionId)?.label ?? '—'} />
            <Fact label={f.level} value={values ? levels[values.studyLevel] : '—'} />
          </dl>
        )}
        <div hidden={otherSide} className="flex flex-col gap-1.5">
          <TextField name="name" label={f.name} mark placeholder={f.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} maxLength={160} error={fieldError('name')} />
          {hint('name')}
          {backButton('name')}
        </div>
        {otherSide && <OtherText {...otherProps('name')} label={f.name} />}
        {!isStream && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Markable {...markOf('internalCode', f.internalCode)}>
              <TextField name="internalCode" label={f.internalCode} placeholder={f.internalPlaceholder} value={internalCode} onChange={(e) => setInternalCode(e.target.value)} maxLength={20} />
            </Markable>
            <Markable {...markOf('faculty', f.faculty)}>
              <TextField name="faculty" label={f.faculty} placeholder={f.facultyPlaceholder} value={faculty} onChange={(e) => setFaculty(e.target.value)} maxLength={160} />
            </Markable>
          </div>
        )}
      </Section>

      <Section hidden={step !== 1}>
        {!afterForm3 && (
          <div className="flex flex-col gap-2">
            <Markable {...markOf('necCode', f.nec)}>
              <Dropdown label={f.nec} info={f.necHint} value={necCode} onChange={chooseNec} options={necFields} placeholder={f.necPlaceholder} noMatchesLabel={noMatches} />
            </Markable>
            {hint('necCode')}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
          <Markable {...markOf('durationSemesters', f.duration)}>
            <TextField
              name="durationSemesters"
              label={f.duration}
              inputMode="numeric"
              value={duration}
              onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))}
              placeholder={placeholders[level]}
              hint={durationHint}
              error={fieldError('durationSemesters')}
            />
          </Markable>
          {!isStream && (
            <Markable {...markOf('studyMode', f.studyMode)}>
              <Dropdown
                label={f.studyMode}
                value={studyMode}
                onChange={setStudyMode}
                options={StudyModes.map((m) => ({ value: m, label: f.studyModes[m] }))}
                placeholder={f.studyModePlaceholder}
                noMatchesLabel={noMatches}
                searchable={false}
              />
            </Markable>
          )}
        </div>
        {hint('durationSemesters')}
        {hint('studyMode')}
        {!isStream && (
          <Markable {...markOf('campuses', f.campuses)}>
            <ListInput
              id="campuses"
              label={f.campuses}
              placeholder={f.campusesPlaceholder}
              items={campuses}
              onChange={setCampuses}
              most={MAX_CAMPUSES}
              max={120}
              add={f.addItem}
              remove={f.removeItem}
            />
          </Markable>
        )}
        {!isStream && hint('campuses')}
        <div className="flex flex-col gap-2">
          <Markable {...markOf('fieldIds', f.fields)}>
            <Dropdown
              label={f.fields}
              info={f.fieldsHint}
              value=""
              onChange={(id) => id && !fieldIds.includes(id) && fieldIds.length < 10 && setFieldIds([...fieldIds, id])}
              options={fields.filter((o) => !fieldIds.includes(o.value))}
              placeholder={f.fieldsPlaceholder}
              noMatchesLabel={noMatches}
              resetAfterChoice
            />
          </Markable>
          {fieldIds.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {fieldIds.map((id) => (
                <li key={id} className="flex items-center gap-1 rounded-full bg-info-soft py-1 pl-3 pr-1 text-info-ink text-sm font-medium">
                  {fieldLabel(id)}
                  <button type="button" onClick={() => setFieldIds(fieldIds.filter((x) => x !== id))} aria-label={format(f.removeItem, { item: fieldLabel(id) })} className="flex size-7 items-center justify-center rounded-full hover:bg-white">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      {!isStream && (
        <Section hidden={step !== 2}>
          <LabelWithInfo label={f.flagsTitle} info={f.flagsHint} />
          <div className="-mt-2 grid gap-2 sm:grid-cols-2">
            {FLAGS.map((k) => (
              <Check
                key={k}
                label={{ hasInterview: f.interview, bumiputeraOnly: f.bumiputera, isStem: f.stem, isTvet: f.tvet, jointDegree: f.jointDegree, feeder: f.feeder }[k]}
                checked={flags[k]}
                onChange={(on) => setFlags({ ...flags, [k]: on })}
              />
            ))}
          </div>
          {FLAGS.filter((k) => differs.has(k)).map((k) => (
            <EpanduanHint key={k} label={`${fieldName[k]} · ${f.fill.differs}`} value={shown(k)} use={f.fill.use} onUse={() => use(k)} />
          ))}

          {/* Entry routes and the average merit: from ePanduan's candidate lists, kept with the programme. */}
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <LabelWithInfo label={f.entryRoutes} info={f.entryRoutesHint} />
            <div className="flex flex-wrap gap-2">
              {/* One saved earlier stays, so it can be taken off. */}
              {EntryRoutes.filter((route) => routesForLevel(level).includes(route) || routeRows.some((r) => r.entryRoute === route)).map((route) => {
                const on = routeRows.some((r) => r.entryRoute === route);
                return (
                  <button
                    key={route}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setRouteRows((rows) => (on ? rows.filter((r) => r.entryRoute !== route) : [...rows, ...rowsOf(route)]))}
                    className={`min-h-9 rounded-full border px-3 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 ${
                      on ? 'border-navy bg-navy text-white' : 'border-line bg-white text-navy hover:bg-bg'
                    }`}
                  >
                    {routeNames[route] ?? route}
                  </button>
                );
              })}
            </div>
            {hint('routes')}
          </div>
          <div hidden={afterForm3} className="grid gap-4 sm:grid-cols-2">
            <Markable {...markOf('merit', f.merit)}>
              <TextField name="meritInput" label={f.merit} inputMode="decimal" value={merit} onChange={(e) => setMerit(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} placeholder={f.meritPlaceholder} info={f.meritHint} error={fieldError('averageMerit')} />
            </Markable>
            <TextField name="meritYearInput" label={f.meritYear} inputMode="numeric" value={meritYear} onChange={(e) => setMeritYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={f.meritYearPlaceholder} mark={!!merit} error={fieldError('meritYear')} />
          </div>
          {hint('merit')}
        </Section>
      )}

      {!isStream && (
        <Section hidden={step !== 3}>
          {otherSide && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold">{f.careers}</p>
                <InfoTip text={format(f.translate.careersInfo, { lang: CODE[official] })} />
              </div>
              {careers.length === 0 ? (
                <p className="text-[13px] text-muted">{f.translate.noCareers}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {careers.map((c) => (
                    <li key={c}>
                      <OtherText {...otherProps(`career:${c}`)} label={c} compact />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div hidden={otherSide} className="flex flex-col gap-4">
          <Markable {...markOf('careers', f.careers)}>
            <ListInput
              id="careers"
              label={f.careers}
              placeholder={f.careersPlaceholder}
              items={careers}
              onChange={setCareers}
              most={40}
              max={120}
              add={f.addItem}
              remove={f.removeItem}
            />
          </Markable>
          {hint('careers')}
          <Markable {...markOf('fees', f.fees)}>
            <Area name="fees" label={f.fees} placeholder={f.feesPlaceholder} value={fees} onChange={setFees} max={1000} />
          </Markable>
          {hint('fees')}
          {backButton('fees')}
          <Markable {...markOf('note', f.note)}>
            <Area name="note" label={f.note} placeholder={f.notePlaceholder} value={note} onChange={setNote} max={2000} />
          </Markable>
          {hint('note')}
          {backButton('note')}
          </div>
          {otherSide && <OtherText {...otherProps('fees')} label={f.fees} multiline />}
          {otherSide && <OtherText {...otherProps('note')} label={f.note} multiline />}
          <Markable {...markOf('sourceUrl', f.sourceUrl)}>
            <TextField
              name="sourceUrl"
              label={f.sourceUrl}
              placeholder={f.sourcePlaceholder}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              onBlur={() => setTouched({ ...touched, sourceUrl: true })}
              inputMode="url"
              info={f.sourceHint}
              error={sourceError}
            />
          </Markable>
        </Section>
      )}
      {values && <IgnoredBlanks programmeId={values.id} blanks={emptyIn[step] ?? []} t={t.programme.blank} />}

      </div>
      {/* One bar on every step, at the foot of the form (it does not float over the fields): back on the left, forward on the right. */}
      <div className="rounded-b-[14px] border-t border-line bg-white px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          {/* Each button has its own key, so a click on "Next" can never land on the "Save" button that replaces it. */}
          {step === 0 ? (
            <button key="cancel" type="button" onClick={cancel} className={buttonClass('ghost')}>
              {f.cancel}
            </button>
          ) : (
            <button key="back" type="button" onClick={() => goTo(step - 1)} className={buttonClass('secondary')}>
              <IconText icon="arrowLeft">{f.steps.back}</IconText>
            </button>
          )}
          <span className="ml-auto" />
          {last ? (
            <>
            <button key="save" type="submit" disabled={pending} onClick={() => setPublishing(false)} className={`${buttonClass(mode === 'change' ? 'secondary' : 'primary')} ml-auto sm:ml-0`}>
              <IconText icon={mode === 'new' ? 'plus' : 'save'} busy={pending && !publishing}>
                {mode === 'new' ? f.create : mode === 'change' ? f.saveChange : f.save}
              </IconText>
            </button>
            {/* Correcting a live programme is one press: students see it as soon as it is saved. */}
            {mode === 'change' && (
              <button key="publish" type="submit" name="intent" value="publish" disabled={pending} onClick={() => setPublishing(true)} className={buttonClass('primary')}>
                <IconText icon="checkCircle" busy={pending && publishing}>
                  {f.savePublish}
                </IconText>
              </button>
            )}
            </>
          ) : (
            <button key="next" type="button" onClick={() => goTo(step + 1)} className={`${buttonClass('primary')} group ml-auto sm:ml-0`}>
              <span>{f.steps.next}</span>
              <AdminIcon name="arrowRight" size={16} className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </button>
          )}
        </div>
      </div>
      </div>
      <Modal
        open={askTranslate}
        onClose={() => setAskTranslate(false)}
        icon={<AdminIcon name="sparkle" size={20} />}
        title={format(f.translate.askTitle, { lang: CODE[otherLang] })}
        description={format(f.translate.ask, { n: missingOther.length, lang: CODE[otherLang] })}
        footer={
          <>
            <button type="button" onClick={saveAnyway} className={buttonClass('secondary')}>
              {f.translate.askNo}
            </button>
            <button type="button" onClick={translateThenCheck} className={buttonClass('primary')} data-autofocus>
              <IconText icon="sparkle">{f.translate.askYes}</IconText>
            </button>
          </>
        }
      />
      <Modal
        open={leaving}
        onClose={() => setLeaving(false)}
        alert
        tone="danger"
        icon={<AdminIcon name="alert" size={20} />}
        title={f.leave.title}
        description={f.leave.message}
        footer={
          <>
            <button type="button" onClick={() => setLeaving(false)} className={buttonClass('secondary')} data-autofocus>
              {f.leave.stay}
            </button>
            <button type="button" onClick={() => router.push(cancelHref)} className={buttonClass('dangerSolid')}>
              <IconText icon="trash">{f.leave.discard}</IconText>
            </button>
          </>
        }
      />
    </form>
  );
}

/**
 * A text in the other language: what to write (or fill with "Translate"), with the official wording under it to
 * check against. Without the official text there is nothing to translate yet.
 */
export function OtherText({ label, source, value, onChange, onTranslate, busy, failed, code, t, multiline, compact }: {
  label: string;
  source: string;
  value: string;
  onChange: (v: string) => void;
  onTranslate: () => void;
  busy: boolean;
  failed: boolean;
  code: string;
  t: Dictionary['admin']['programmeForm']['translate'];
  multiline?: boolean;
  compact?: boolean;
}) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-2 ${compact ? 'rounded-[12px] border border-line p-3' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={compact ? 'text-[13px] font-medium text-muted' : 'text-sm font-semibold'}>
          {label}
        </label>
        {source && (
          <button type="button" onClick={onTranslate} disabled={busy} className={buttonClass('ghost', 'sm')}>
            <IconText icon="sparkle" busy={busy}>
              {t.auto}
            </IconText>
          </button>
        )}
      </div>
      {multiline ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={3} className={fieldClass} />
      ) : (
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className={fieldClass} />
      )}
      {!compact && source && (
        <p className="line-clamp-2 text-[13px] text-muted">
          <span className="font-semibold">{code}:</span> {source}
        </p>
      )}
      {/* Written here first: the official side then has "Translate from …" under the same field. */}
      {!source && value.trim() && <p className="text-[13px] text-muted">{format(t.backHint, { lang: code })}</p>}
      {failed && <p className="text-[13px] text-warn-ink">{t.failed}</p>}
    </div>
  );
}

/**
 * A field that is marked in the warning colour while it is empty, with "Ignore" under it. The wrapper is always there,
 * so the field keeps its focus when the mark goes away on the first letter typed.
 */
function Markable({ field, blank, label, onIgnore, t, children }: { field: string; blank: boolean; label: string; onIgnore: () => void; t: Dictionary['admin']['programme']['blank']; children: ReactNode }) {
  return (
    <div data-field={field} className={`flex min-w-0 flex-col gap-1.5 ${blank ? '[&_[data-box]]:border-warn [&_[data-box]]:bg-warn-soft [&_input]:border-warn [&_input]:bg-warn-soft [&_textarea]:border-warn [&_textarea]:bg-warn-soft' : ''}`}>
      {children}
      {blank && <BlankNote label={label} onIgnore={onIgnore} t={t} />}
    </div>
  );
}

/** A group's name with its note behind an "i". */
function LabelWithInfo({ label, info }: { label: string; info: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <p className="text-sm font-semibold">{label}</p>
      <InfoTip text={info} />
    </div>
  );
}

function Section({ title, children, hidden }: { title?: string; children: ReactNode; hidden?: boolean }) {
  return (
    <section hidden={hidden} className="flex flex-col gap-4">
      {title && <h3 className="border-b border-line pb-2 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h3>}
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="text-[15px]">{value}</dd>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${checked ? 'border-navy/40 bg-info-soft' : 'border-line bg-white hover:border-navy/30'}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-navy" />
      {label}
    </label>
  );
}

function Area({ name, label, placeholder, value, onChange, max }: { name: string; label: string; placeholder: string; value: string; onChange: (v: string) => void; max: number }) {
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold">
      {label}
      <textarea
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        maxLength={max}
        placeholder={placeholder}
        className={fieldClass}
      />
    </label>
  );
}

/** A list typed one item at a time (Enter or "add"), shown as removable chips: campuses, careers. `id` is its field name. */
function ListInput({ id, label, placeholder, items, onChange, most, max, add, remove }: {
  id: string;
  label: string;
  placeholder: string;
  items: string[];
  onChange: (items: string[]) => void;
  most: number;
  max: number;
  add: string;
  remove: string;
}) {
  const [draft, setDraft] = useState('');
  const item = draft.trim().slice(0, max);
  const isNew = !!item && items.length < most && !items.some((x) => x.toLowerCase() === item.toLowerCase());
  const push = () => {
    if (isNew) onChange([...items, item]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter adds the item here instead of moving the form on.
    if (e.key === 'Enter') {
      e.preventDefault();
      push();
    }
  };
  return (
    <div className="flex flex-col gap-2">
      {/* Typed but not added yet: sent with the form too, so it is never lost. */}
      {isNew && <input type="hidden" name={id} value={item} />}
      <label htmlFor={`${id}-input`} className="text-sm font-semibold">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-input`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          placeholder={placeholder}
          maxLength={max}
          disabled={items.length >= most}
          className={fieldClass}
        />
        <button type="button" onClick={push} disabled={!draft.trim()} className={buttonClass('secondary')}>
          <IconText icon="plus">{add}</IconText>
        </button>
      </div>
      {items.length > 0 && (
        <ul className="flex max-h-[220px] flex-wrap gap-2 overflow-y-auto">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-1 rounded-full bg-info-soft py-1 pl-3 pr-1 text-info-ink text-sm font-medium">
              {item}
              <button type="button" onClick={() => onChange(items.filter((x) => x !== item))} aria-label={format(remove, { item })} className="flex size-7 items-center justify-center rounded-full hover:bg-white">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "ePanduan: <value>  [Use]" under a field whose value differs from ePanduan's. */
function EpanduanHint({ label, value, use, onUse }: { label: string; value: string; use: string; onUse: () => void }) {
  return (
    <p className="flex flex-wrap items-start gap-2 rounded-[10px] bg-warn-soft px-3 py-2 text-[13px] text-warn-ink">
      <span className="font-semibold">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value.length > 220 ? `${value.slice(0, 220)}…` : value}</span>
      <button type="button" onClick={onUse} className="shrink-0 rounded-md px-2 py-0.5 font-semibold text-navy underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50">
        {use}
      </button>
    </p>
  );
}

