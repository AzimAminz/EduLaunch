'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { EntryRoute, RequirementPart } from '@edulaunch/contracts';
import { discardRequirement, saveRequirement, type AdminFormState } from '@/lib/admin/actions';
import type { ProgrammeText } from '@/lib/admin/api';
import { linesFromGroup, readSentence, type CategoryGroup } from '@/lib/admin/epanduan-text';
import { suggestText } from '@/lib/admin/programme-text-actions';
import { checkLines, EditorRuleTypes, gradesFor, isUnchecked, lineSummary, newLine, SectionSuggestions, subjectQualificationsFor, type EditorLine, type LineProblem } from '@/lib/admin/requirement-form';
import { describeRequirement } from '@/lib/catalogue/requirements';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { FormAlert } from '@/components/auth/fields';
import { Dropdown, type DropdownOption } from '@/components/ui/dropdown';
import { InfoTip } from '@/components/ui/info-tip';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { CategoryTabs } from './category-tabs';
import { LinesView } from './requirement-lines-view';
import { RequirementSteps } from './requirement-steps';
import { AdminIcon } from './icons';
import { Menu, menuItemClass } from './menu';
import { OtherText } from './programme-form';
import { JoinMark, joinClass } from './requirement-blocks';
import { StepList } from './stepper';
import { Toast } from './toast';
import { Callout, IconText, buttonClass, fieldClass, focusRing, iconButtonClass } from './ui';
import { FromField } from './from-field';

export interface EditorSubject {
  id: string;
  label: string;
  qualification: string;
  keywords: string[];
}

/** An NEC field (4 digits) a "diploma in a related field" line can name. */
export interface EditorNecField {
  code: string;
  name: string;
  /** The official English name, when `name` is a translation; still searchable. */
  official?: string;
}

/** NEC fields for related-field lines: options to pick from, and the name of a code. */
const NecFields = createContext<{ options: DropdownOption[]; name: (code: string) => string }>({ options: [], name: (code) => code });

/** What ePanduan lists for this programme and route, grouped by categories with the same text. */
export interface EditorSource {
  groups: CategoryGroup[];
  /** The list page of each group's first category, used as the source link. */
  sourceUrls: string[];
}

type EditorDict = Pick<Dictionary, 'admin' | 'requirements' | 'directory'>;

/** The editor's words in the other language: its labels, and the names of subjects and NEC fields. */
export interface RequirementWords {
  dict: EditorDict;
  subjectNames: Record<string, string>;
  necFields: EditorNecField[];
}

interface RequirementEditorProps {
  locale: Locale;
  id: string;
  programmeId: string;
  entryRoute: EntryRoute;
  initial: { sourceUrl: string; sourceCategory: string | null; lines: EditorLine[] };
  subjects: EditorSubject[];
  /** The 157 NEC fields, for "diploma in a related field" lines. */
  necFields?: EditorNecField[];
  epanduan?: EditorSource | null;
  /** ePanduan category (`jenprog:category`) to fill an empty draft from when it opens. */
  autoFill?: string | null;
  /** The draft was just made from approved requirements of another programme (copy) or from ePanduan's text. */
  copied?: 'copy' | 'epanduan' | null;
  dict: EditorDict;
  /** This version's sentences with their wording in the other language. */
  texts?: ProgrammeText[];
  /** The editor's words in the other language, so switching to it turns the whole editor into that language. */
  inOther?: RequirementWords;
}

const isUrl = (v: string) => /^https?:\/\/\S+$/.test(v.trim());
const PARTS: RequirementPart[] = ['general', 'special'];
const CODE = { ms: 'BM', en: 'EN' } as const;

/**
 * The requirement editor, shaped like the official source: Syarat Am and Syarat Khas, lines under SPM / STPM / MUET
 * headings, joined by DAN or ATAU. Each line keeps the official sentence and, when it can be checked, the rule a
 * student's results are matched with. Lines can be filled from ePanduan, then edited, moved, added and removed.
 * Like the programme form, the steps run down the side with the text language under them: the other language shows
 * each sentence's translation to check, write or fill with the model, either way.
 */
export function RequirementEditor(props: RequirementEditorProps) {
  const { locale, id, programmeId, entryRoute, initial, epanduan, autoFill, copied = null, texts = [], inOther } = props;
  // The language the sentences are written in (BM nearly always, as on ePanduan); the other side holds translations.
  const [official] = useState<Locale>(() => {
    const own = texts.filter((x) => x.part === 'sentence');
    return own.length ? (own.filter((x) => x.sourceLanguage === 'en').length * 2 > own.length ? 'en' : 'ms') : locale;
  });
  const otherLang: Locale = official === 'ms' ? 'en' : 'ms';
  const [shownLang, setShownLang] = useState<Locale>(official);
  const otherSide = shownLang !== official;
  // The whole editor reads in the language shown: labels, kinds, subject and NEC names.
  const words = shownLang !== locale && inOther ? inOther : null;
  const dict = words?.dict ?? props.dict;
  const subjects = useMemo(() => (words ? props.subjects.map((s) => ({ ...s, label: words.subjectNames[s.id] ?? s.label })) : props.subjects), [words, props.subjects]);
  const necFields = useMemo(() => words?.necFields ?? props.necFields ?? [], [words, props.necFields]);
  const t = dict.admin.requirement;
  const f = dict.admin.programmeForm;
  const m = dict.admin.institutions.import;
  const errors = dict.admin.errors;
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const nec = useMemo(() => {
    const names = new Map(necFields.map((x) => [x.code, x.name]));
    return {
      names,
      options: necFields.map((x) => ({ value: x.code, label: `${x.code} ${x.name}`, keywords: [x.name, x.official ?? ''] })),
      name: (code: string) => (names.has(code) ? `${code} ${names.get(code)}` : code),
    };
  }, [necFields]);
  const validGrade = (subjectId: string, grade: string) => gradesFor(subjectById.get(subjectId)?.qualification).includes(grade);
  /** Both parts of one ePanduan group as lines, with its page as the source. */
  const fromGroup = (index: number) => {
    const group = epanduan!.groups[index]!;
    const first = group.categories[0];
    return {
      lines: linesFromGroup(group, subjects, validGrade),
      sourceUrl: epanduan!.sourceUrls[index] ?? initial.sourceUrl,
      sourceCategory: first ? `${first.jenprog}:${first.category}` : null,
    };
  };
  // Started from an ePanduan category: an empty draft opens filled from it (nothing is saved until the admin saves).
  const [start] = useState(() => {
    const index = !initial.lines.length && autoFill && epanduan ? epanduan.groups.findIndex((g) => g.categories.some((c) => `${c.jenprog}:${c.category}` === autoFill)) : -1;
    return index >= 0 ? { ...fromGroup(index), filled: true } : { ...initial, filled: false };
  });
  const [sourceUrl, setSourceUrl] = useState(start.sourceUrl);
  const [sourceCategory, setSourceCategory] = useState(start.sourceCategory);
  const [lines, setLines] = useState<EditorLine[]>(start.lines);
  const [autoFilled, setAutoFilled] = useState(start.filled || !!copied);
  const [open, setOpen] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmFill, setConfirmFill] = useState<number | null>(null);
  const [sourceMissing, setSourceMissing] = useState(false);
  // The ePanduan text and the students' view open beside the form, so the form keeps the whole width.
  const [panel, setPanel] = useState<'source' | 'preview' | null>(null);
  // 1 Syarat Am, 2 Syarat Khas, 3 check and send (step 0, the route, was chosen before the draft existed).
  const [step, setStep] = useState(1);
  const sourceRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Each sentence in the other language: as stored, or as the admin wrote or filled it here (by line).
  const [known] = useState(() => new Map(texts.filter((x) => x.part === 'sentence' && x.translated && x.status !== 'rejected').map((x) => [x.source, x.translated!])));
  const [otherByLine, setOtherByLine] = useState<Map<string, string>>(() => new Map());
  const [busyOther, setBusyOther] = useState<Set<string>>(() => new Set());
  const [failedOther, setFailedOther] = useState<Set<string>>(() => new Set());
  const otherOf = (line: EditorLine) => otherByLine.get(line.key) ?? known.get(line.text.trim()) ?? '';
  const setOther = (key: string, value: string) => setOtherByLine((map) => new Map(map).set(key, value));
  const mark = (key: string, on: boolean, set: typeof setBusyOther) => set((b) => (on ? new Set(b).add(key) : new Set([...b].filter((y) => y !== key))));
  const missingOther = lines.filter((l) => l.text.trim() && !otherOf(l).trim());
  /** Written in the other language only: the sentence can be filled from it. */
  const missingOfficial = lines.filter((l) => !l.text.trim() && otherOf(l).trim());
  /**
   * Asks the model for each sentence in the other language, one after another, for the admin to check. `back` goes
   * the other way: from what was written in the other language into the sentence, which is then read for its values.
   */
  const translateLines = async (items: EditorLine[], back = false) => {
    for (const line of items) {
      const text = back ? otherOf(line).trim() : line.text.trim();
      if (!text) continue;
      mark(line.key, true, setBusyOther);
      mark(line.key, false, setFailedOther);
      const out = await suggestText(locale, 'requirement', text, back ? otherLang : official).catch(() => ({ ok: false, translated: null }));
      mark(line.key, false, setBusyOther);
      if (!out.translated) mark(line.key, true, setFailedOther);
      else if (back) update(line.key, { text: out.translated, ...readSentence(out.translated, line.section || null, subjects, validGrade) });
      else setOther(line.key, out.translated);
    }
  };
  const translating = busyOther.size > 0;
  /** Both languages of each sentence the admin wrote or checked, sent with the form. */
  const keptOther = [
    ...new Map(
      lines
        .filter((l) => l.text.trim() && otherOf(l).trim() && otherOf(l).trim() !== known.get(l.text.trim()))
        .map((l) => [l.text.trim(), { kind: 'requirement' as const, source: l.text.trim(), sourceLanguage: official, translated: otherOf(l).trim() }]),
    ).values(),
  ].slice(0, 60);
  // Saving with sentences that have no other language asks once whether to translate them first.
  const [askTranslate, setAskTranslate] = useState(false);
  const askedTranslate = useRef(false);
  const submitter = useRef<HTMLElement | null>(null);

  // The editing key is left out (undefined is dropped by JSON), so only real changes count.
  const snapshot = JSON.stringify({ sourceUrl, sourceCategory, lines: lines.map((l) => ({ ...l, key: undefined })) });
  // What is unsaved includes translations written here.
  const everything = `${snapshot}|${JSON.stringify(keptOther)}`;
  // Lines filled on opening are not saved yet.
  const [savedSnapshot, setSavedSnapshot] = useState(start.filled ? '' : everything);
  const [sentSnapshot, setSentSnapshot] = useState(everything);
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(saveRequirement, {}, () => {
    setAttempted(true);
    setSentSnapshot(everything);
  });
  const [seenSave, setSeenSave] = useState(state.savedAt);
  if (state.savedAt !== seenSave) {
    setSeenSave(state.savedAt);
    if (state.savedAt) setSavedSnapshot(sentSnapshot);
  }
  const [discardState, onDiscard, discarding] = useFormAction<AdminFormState>(discardRequirement, {});

  const allowed = subjectQualificationsFor(entryRoute);
  const subjectOptions: DropdownOption[] = useMemo(
    () => subjects.filter((s) => allowed.includes(s.qualification as never)).map((s) => ({ value: s.id, label: s.label, keywords: s.keywords })),
    [subjects, allowed],
  );

  const checked = checkLines(lines);
  const shownProblems = attempted ? checked.problems : [];
  const problemsOf = (line: EditorLine) => shownProblems.filter((p) => p.line === lines.indexOf(line)).map((p) => p.problem);

  // What students will see, from the complete lines only.
  const previewRules = checked.rules
    .filter((r) => (r.conditionType === 'min_grade' ? r.subjectId && r.minGrade : r.conditionType === 'subjects_from_list' ? r.subjectIds.length > 0 && r.minGrade : true))
    .map((r, i) => ({ ...r, id: `${i}` }));
  const preview = describeRequirement(
    { requirementId: id, programId: programmeId, entryRoute, versionNo: 1, sourceCategory, rules: previewRules },
    new Map(subjects.map((s) => [s.id, s.label])),
    dict.requirements,
  ).items;

  const dirty = everything !== savedSnapshot;
  const alert = !pending && state.error ? errors[state.error] : undefined;

  function update(key: string, change: Partial<EditorLine>) {
    setLines((list) => list.map((l) => (l.key === key ? { ...l, ...change } : l)));
  }
  const remove = (key: string) => setLines((list) => list.filter((l) => l.key !== key));
  const move = (key: string, by: -1 | 1) =>
    setLines((list) => {
      const line = list.find((l) => l.key === key)!;
      const same = list.filter((l) => l.part === line.part && l.section === line.section);
      const target = same[same.indexOf(line) + by];
      if (!target) return list;
      const a = list.indexOf(line);
      const b = list.indexOf(target);
      const next = [...list];
      [next[a], next[b]] = [next[b]!, next[a]!];
      return next;
    });
  /** A new line at the end of one section (the tab it was added from). */
  const add = (part: RequirementPart, section: string) => {
    const line = newLine(part, { section });
    setLines((list) => {
      const last = list.findLastIndex((l) => l.part === part && l.section === section);
      return last < 0 ? [...list, line] : [...list.slice(0, last + 1), line, ...list.slice(last + 1)];
    });
    // A new line opens with its sentence field ready to type (it fills the kind and values).
    setOpen(line.key);
  };
  const removeSection = (part: RequirementPart, section: string) => setLines((list) => list.filter((l) => l.part !== part || l.section !== section));
  /** Fills both parts from one ePanduan group (replacing what is there), with its page as the source. */
  const fill = (index: number) => {
    const next = fromGroup(index);
    setLines(next.lines);
    setSourceUrl(next.sourceUrl);
    setSourceCategory(next.sourceCategory);
    setConfirmFill(null);
    setOpen(null);
  };

  const goTo = (next: number) => {
    setStep(next);
    setOpen(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const stepOfLine = (line: EditorLine | undefined) => (line?.part === 'special' ? 2 : 1);
  const translateThenCheck = () => {
    askedTranslate.current = true;
    setAskTranslate(false);
    setShownLang(otherLang);
    goTo(stepOfLine(missingOther[0]));
    void translateLines(missingOther);
  };
  const saveAnyway = () => {
    askedTranslate.current = true;
    setAskTranslate(false);
    formRef.current?.requestSubmit(submitter.current ?? undefined);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (button?.value === 'publish') {
      // Back to the step that needs fixing: a line with a problem, else the source link (on the Syarat Am step).
      const bad = checked.problems[0];
      if (bad || !isUrl(sourceUrl)) {
        event.preventDefault();
        setAttempted(true);
        // The sentences and the link are written on the official side.
        setShownLang(official);
        if (bad) {
          goTo(stepOfLine(lines[bad.line]));
          return;
        }
        setSourceMissing(true);
        setStep(1);
        requestAnimationFrame(() => {
          sourceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          sourceRef.current?.focus({ preventScroll: true });
        });
        return;
      }
    }
    if (!askedTranslate.current && missingOther.length && !translating) {
      event.preventDefault();
      submitter.current = button;
      setAskTranslate(true);
      return;
    }
    onSubmit(event);
  };

  const categoryText = (group: CategoryGroup) => group.categories.map((c) => (m.categories as Record<string, string>)[`${c.jenprog}:${c.category}`] ?? c.category).join(' · ');

  const subjectNames = new Map(subjects.map((s) => [s.id, s.label]));
  const hasSource = !!epanduan?.groups.length;
  const stepTitles = t.steps.slice(1);
  const stepHint = [t.parts.generalHint, t.parts.specialHint, null][step - 1];
  /** Each sentence in the other language, for the review on that side (the sentence itself while it has none). */
  const otherByText = new Map(lines.map((l) => [l.text, otherOf(l).trim() || l.text]));

  const previewList = (look: string) =>
    preview.length === 0 ? (
      <p className="text-sm text-muted">{t.preview.empty}</p>
    ) : (
      <ul className={look}>
        {preview.map((item, i) => (
          <li key={i} className="rounded-[12px] bg-bg px-3.5 py-2.5">
            <p className="text-sm font-semibold">{item.title}</p>
            <p className="text-[13px] text-muted">{item.detail}</p>
          </li>
        ))}
      </ul>
    );
  const panelButton = (which: 'source' | 'preview') => (
    <button type="button" onClick={() => setPanel(which)} aria-haspopup="dialog" className={buttonClass('secondary', 'sm')}>
      <IconText icon={which === 'source' ? 'external' : 'eye'}>{which === 'source' ? t.suggest.title : t.preview.title}</IconText>
    </button>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[288px_minmax(0,1fr)]">
      {/* The steps down the side (a row of numbers on a phone), and the text language under them. */}
      <aside className="flex min-w-0 flex-col gap-3 rounded-[14px] border border-line bg-white p-3 lg:sticky lg:top-6">
        <div className="px-1 py-1 lg:hidden">
          <RequirementSteps labels={t.steps} step={step} onStep={goTo} />
        </div>
        <div className="max-lg:hidden">
          <StepList labels={stepTitles} hints={t.stepShort} step={step - 1} onStep={(i) => goTo(i + 1)} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-2.5 pb-1 pt-3 lg:flex-col lg:items-start">
          <p className="text-[12px] font-semibold text-muted">{f.language}</p>
          <div role="group" aria-label={f.language} className="inline-flex rounded-[10px] border border-line bg-white p-1">
            {([official, otherLang] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={shownLang === l}
                onClick={() => {
                  setShownLang(l);
                  setOpen(null);
                }}
                className={`inline-flex h-9 min-w-14 items-center justify-center gap-1.5 rounded-[7px] px-3.5 text-sm font-semibold transition-colors duration-150 ${focusRing} ${shownLang === l ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`}
              >
                {CODE[l]}
                {l === otherLang && missingOther.length > 0 && <span className="min-w-5 rounded-full bg-yellow px-1.5 text-center text-[12px] leading-5 tabular-nums text-navy">{missingOther.length}</span>}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted max-lg:hidden">{otherSide ? format(f.translate.checkNote, { lang: CODE[official] }) : f.translate.officialNote}</p>
          {!otherSide && missingOfficial.length > 0 && (
            <button type="button" onClick={() => void translateLines(missingOfficial, true)} disabled={translating} className={buttonClass('secondary', 'sm')}>
              <IconText icon="sparkle" busy={translating}>
                {format(f.translate.allFrom, { lang: CODE[otherLang], n: missingOfficial.length })}
              </IconText>
            </button>
          )}
          {otherSide && missingOther.length > 0 && (
            <button type="button" onClick={() => void translateLines(missingOther)} disabled={translating} className={buttonClass('secondary', 'sm')}>
              <IconText icon="sparkle" busy={translating}>
                {format(f.translate.all, { n: missingOther.length })}
              </IconText>
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col rounded-[14px] border border-line bg-white">
        <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">{format(f.stepOf, { n: step, total: stepTitles.length })}</p>
              <div className="flex items-center gap-1.5">
                <h2 className="text-[22px] font-bold leading-tight text-navy">{stepTitles[step - 1]}</h2>
                {stepHint && <InfoTip text={stepHint} />}
              </div>
            </div>
            {step < 3 && (
              <div className="flex flex-wrap gap-2">
                {hasSource && panelButton('source')}
                {panelButton('preview')}
              </div>
            )}
          </header>

          <form id="requirement-form" ref={formRef} onSubmit={submit} className="flex flex-col gap-6">
            <input type="hidden" name="locale" value={locale} />
            <FromField />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="state" value={snapshot} />
            <input type="hidden" name="programId" value={programmeId} />
            <input type="hidden" name="translations" value={JSON.stringify(keptOther)} />

            <section hidden={step !== 1 || otherSide} className="flex flex-col gap-3 rounded-[14px] bg-info-soft/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <label htmlFor="source-url" className="flex items-center gap-2 text-sm font-semibold">
                  <AdminIcon name="link" size={16} className="text-muted" />
                  {t.source.label}
                  <span aria-hidden className="text-bad">*</span>
                </label>
                {hasSource && (
                  <div className="flex flex-wrap gap-2">
                    {epanduan!.groups.map((group, i) => (
                      <button key={group.key} type="button" onClick={() => (lines.length ? setConfirmFill(i) : fill(i))} className={buttonClass(lines.length ? 'secondary' : 'primary', 'sm')}>
                        <IconText icon="sparkle">{epanduan!.groups.length > 1 ? format(t.fill.fromCategory, { category: categoryText(group) }) : t.fill.button}</IconText>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {autoFilled && (
                <Callout
                  tone="ok"
                  role="status"
                  action={
                    <button type="button" onClick={() => setAutoFilled(false)} aria-label={dict.admin.nav.close} className={iconButtonClass}>
                      <AdminIcon name="x" size={16} />
                    </button>
                  }
                >
                  {format(start.filled || copied === 'epanduan' ? t.fill.autoFilled : t.fill.copied, { count: lines.length })}
                </Callout>
              )}
              {confirmFill !== null && (
                <div role="alertdialog" aria-label={t.fill.replaceYes} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-warn-soft px-4 py-3 text-warn-ink">
                  <AdminIcon name="alert" size={18} />
                  <p className="flex-1 text-sm">{format(t.fill.replaceConfirm, { count: lines.length })}</p>
                  <button type="button" onClick={() => setConfirmFill(null)} className={buttonClass('secondary', 'sm')}>
                    {dict.admin.programme.actions.cancel}
                  </button>
                  <button type="button" onClick={() => fill(confirmFill)} className={buttonClass('primary', 'sm')}>
                    {t.fill.replaceYes}
                  </button>
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="source-url"
                  ref={sourceRef}
                  value={sourceUrl}
                  onChange={(e) => {
                    setSourceUrl(e.target.value);
                    setSourceMissing(false);
                  }}
                  aria-required
                  aria-invalid={sourceMissing || (attempted && !!sourceUrl && !isUrl(sourceUrl))}
                  aria-describedby={sourceMissing ? 'source-url-error' : undefined}
                  inputMode="url"
                  placeholder={t.source.placeholder}
                  maxLength={500}
                  className={`${fieldClass} bg-white`}
                />
                {isUrl(sourceUrl) && (
                  <a href={sourceUrl.trim()} target="_blank" rel="noreferrer" className={`${buttonClass('secondary')} bg-white`}>
                    <IconText icon="external">{t.source.open}</IconText>
                  </a>
                )}
              </div>
              {sourceMissing && (
                <p id="source-url-error" className="flex items-center gap-1.5 text-[13px] text-bad-ink">
                  <AdminIcon name="alert" size={14} />
                  {sourceUrl.trim() ? t.source.invalid : t.source.required}
                </p>
              )}
            </section>

            {PARTS.map((part, i) => (
              <div key={part} hidden={step !== i + 1 || otherSide}>
                <NecFields.Provider value={nec}>
                  <PartEditor
                    part={part}
                    lines={lines.filter((l) => l.part === part)}
                    open={open}
                    setOpen={setOpen}
                    t={t}
                    noMatches={dict.directory.noMatches}
                    subjectOptions={subjectOptions}
                    subjectById={subjectById}
                    problemsOf={problemsOf}
                    onChange={update}
                    onRemove={remove}
                    onMove={move}
                    onAdd={(section) => add(part, section)}
                    onRemoveSection={(section) => removeSection(part, section)}
                    readLine={(text, section) => readSentence(text, section || null, subjects, validGrade)}
                    otherBack={(line) =>
                      otherOf(line).trim() && !line.text.trim() ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => void translateLines([line], true)} disabled={busyOther.has(line.key)} className={`${buttonClass('ghost', 'sm')} -ml-2`}>
                            <IconText icon="sparkle" busy={busyOther.has(line.key)}>
                              {format(f.translate.from, { lang: CODE[otherLang] })}
                            </IconText>
                          </button>
                          {failedOther.has(line.key) && <span className="text-[13px] text-warn-ink">{f.translate.failed}</span>}
                        </div>
                      ) : null
                    }
                  />
                </NecFields.Provider>
              </div>
            ))}

            {/* The other language: each sentence's translation, under its section, to check, write or fill. */}
            {otherSide &&
              step < 3 &&
              (() => {
                const own = lines.filter((l) => l.part === PARTS[step - 1]);
                if (!own.length) return <p className="rounded-[12px] bg-bg px-4 py-3 text-sm text-muted">{t.parts.empty}</p>;
                const sections = [...new Set(own.map((l) => l.section))];
                return sections.map((section) => (
                  <section key={section || '-'} className="flex flex-col gap-3">
                    <h3 className="text-[12px] font-bold uppercase tracking-wide text-muted">{section || t.sections.general}</h3>
                    {own
                      .filter((l) => l.section === section)
                      .map((line) => (
                        <div key={line.key} className="rounded-[12px] border border-line p-3 sm:p-4">
                          <OtherText
                            label={lineSummary(line, (sid) => (sid && subjectById.get(sid)?.label) || '?', t, nec.name)}
                            source={line.text.trim()}
                            value={otherOf(line)}
                            onChange={(v) => {
                              setOther(line.key, v);
                              mark(line.key, false, setFailedOther);
                            }}
                            onTranslate={() => void translateLines([line])}
                            busy={busyOther.has(line.key)}
                            failed={failedOther.has(line.key)}
                            code={CODE[official]}
                            t={f.translate}
                            multiline
                          />
                        </div>
                      ))}
                  </section>
                ));
              })()}

            {step === 3 && (
              <section className="flex flex-col gap-4">
                <LinesView lines={lines} subjectNames={subjectNames} necName={nec.name} word={otherSide ? (text) => otherByText.get(text) ?? text : undefined} t={t} />
                <div className="flex flex-col gap-2 rounded-[12px] bg-bg p-4">
                  <h3 className="flex items-center gap-2 text-[13px] font-semibold">
                    <AdminIcon name="eye" size={15} className="text-muted" />
                    {t.preview.title}
                  </h3>
                  {previewList('grid gap-2 md:grid-cols-2 [&>li]:bg-white')}
                </div>
                <p className="flex items-center gap-2 text-[13px] text-muted">
                  <AdminIcon name="external" size={14} />
                  {isUrl(sourceUrl) ? (
                    <a href={sourceUrl.trim()} target="_blank" rel="noreferrer" className="truncate underline hover:text-navy">
                      {sourceUrl.trim()}
                    </a>
                  ) : (
                    <span className="text-bad-ink">{t.source.required}</span>
                  )}
                </p>
              </section>
            )}
          </form>
        </div>

        {/* At the foot of the form: back, what is written, save, and the next step or publish. */}
        <div className="flex flex-col gap-2 border-t border-line p-4 sm:px-6 lg:px-8">
          <FormAlert>{alert ?? (shownProblems.length && !pending ? format(t.problemsSummary, { count: shownProblems.length }) : undefined)}</FormAlert>
          <div className="flex flex-wrap items-center gap-2">
            {step > 1 && (
              <button key="back" type="button" onClick={() => goTo(step - 1)} className={buttonClass('secondary')}>
                <IconText icon="arrowLeft">{t.stepBack}</IconText>
              </button>
            )}
            <p className="hidden min-w-0 flex-1 truncate px-1 text-[13px] text-muted sm:block">
              {format(t.summary, { count: lines.length })}
              {dirty && (
                <span className="ml-2 inline-flex items-center gap-1.5 font-semibold text-warn-ink">
                  <span aria-hidden className="size-2 rounded-full bg-warn" />
                  {t.unsaved}
                </span>
              )}
            </p>
            <span className="flex-1 sm:hidden" />
            <Toast showKey={pending ? undefined : state.savedAt}>{t.saved}</Toast>
            <button key="save" type="submit" form="requirement-form" name="intent" value="save" disabled={pending} className={buttonClass('secondary')}>
              <IconText icon="save">{t.save}</IconText>
            </button>
            {step < 3 ? (
              <button key="next" type="button" onClick={() => goTo(step + 1)} className={`${buttonClass('primary')} group`}>
                <span>{t.stepNext.short}</span>
                <AdminIcon name="arrowRight" size={16} className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </button>
            ) : (
              <button key="publish" type="submit" form="requirement-form" name="intent" value="publish" disabled={pending} className={buttonClass('primary')}>
                <IconText icon="checkCircle" busy={pending}>
                  {t.publish}
                </IconText>
              </button>
            )}
            <Menu label={dict.admin.moreActions} up>
              <button type="button" role="menuitem" onClick={() => setConfirmDiscard(true)} className={menuItemClass(true)}>
                <IconText icon="trash">{t.discard}</IconText>
              </button>
            </Menu>
          </div>
        </div>
      </div>

      <form id={`discard-${id}`} onSubmit={onDiscard} hidden>
        <input type="hidden" name="locale" value={locale} />
        <FromField />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="programId" value={programmeId} />
      </form>
      <Modal open={panel !== null} onClose={() => setPanel(null)} side closeLabel={dict.admin.nav.close} icon={<AdminIcon name={panel === 'source' ? 'external' : 'eye'} size={20} />} title={panel === 'source' ? t.suggest.title : t.preview.title}>
        {panel === 'source' && hasSource && <CategoryTabs groups={epanduan!.groups} m={m} stacked />}
        {panel === 'preview' && previewList('flex flex-col gap-2')}
      </Modal>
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
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        alert
        busy={discarding}
        tone="danger"
        icon={<AdminIcon name="trash" size={20} />}
        title={t.discard}
        description={t.discardConfirm}
        footer={
          <>
            <button type="button" onClick={() => setConfirmDiscard(false)} disabled={discarding} className={buttonClass('secondary')} data-autofocus>
              {dict.admin.programme.actions.cancel}
            </button>
            <button type="submit" form={`discard-${id}`} disabled={discarding} className={buttonClass('dangerSolid')}>
              <IconText icon="trash" busy={discarding}>
                {t.discardYes}
              </IconText>
            </button>
          </>
        }
      >
        {!discarding && discardState.error && <p className="text-[13px] text-bad-ink">{errors[discardState.error]}</p>}
      </Modal>
    </div>
  );
}

type Texts = Dictionary['admin']['requirement'];

interface PartProps {
  part: RequirementPart;
  lines: EditorLine[];
  open: string | null;
  setOpen: (key: string | null) => void;
  t: Texts;
  noMatches: string;
  subjectOptions: DropdownOption[];
  subjectById: ReadonlyMap<string, EditorSubject>;
  problemsOf: (line: EditorLine) => LineProblem[];
  onChange: (key: string, change: Partial<EditorLine>) => void;
  onRemove: (key: string) => void;
  onMove: (key: string, by: -1 | 1) => void;
  onAdd: (section: string) => void;
  onRemoveSection: (section: string) => void;
  readLine: (text: string, section: string) => Partial<EditorLine>;
  /** Under a line written only in the other language: fill its sentence from that. */
  otherBack: (line: EditorLine) => React.ReactNode;
}

/**
 * One part (Syarat Am or Syarat Khas), laid out as the official page groups it: a tab per section (SPM, STPM, MUET…,
 * or "general" for lines under no heading), each with its lines joined by DAN or ATAU. Sections follow one another
 * with DAN. A line is added to the open section; sections can be added and removed.
 */
function PartEditor({ part, lines, open, setOpen, t, noMatches, subjectOptions, subjectById, problemsOf, onChange, onRemove, onMove, onAdd, onRemoveSection, readLine, otherBack }: PartProps) {
  const present = [...new Set(lines.map((l) => l.section))];
  // Sections added but not given a line yet.
  const [added, setAdded] = useState<string[]>([]);
  const sections = [...present, ...added.filter((x) => !present.includes(x))];
  if (sections.length === 0) sections.push('');
  const [chosen, setChosen] = useState<string>(sections[0]!);
  const current = sections.includes(chosen) ? chosen : sections[0]!;
  const [confirmRemove, setConfirmRemove] = useState(false);
  const own = lines.filter((l) => l.section === current);
  const label = (section: string) => section || t.sections.general;
  const addSection = (section: string) => {
    const name = section.trim().toUpperCase();
    if (!name) return;
    if (!sections.includes(name)) setAdded((list) => [...list, name]);
    setChosen(name);
    setConfirmRemove(false);
  };
  const problemCount = (section: string) => lines.filter((l) => l.section === section && problemsOf(l).length).length;

  return (
    // Laid out like the official page, so what is written here reads as students and the system will see it.
    <section aria-label={t.parts[part]} className="flex flex-col gap-3">

      <div className="flex flex-col gap-2 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label={t.sections.label} className="flex flex-wrap gap-1.5">
          {sections.map((section) => {
            const on = section === current;
            const count = lines.filter((l) => l.section === section).length;
            const bad = problemCount(section);
            return (
              <button
                key={section || '-'}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setChosen(section);
                  setConfirmRemove(false);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold uppercase tracking-wide transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 ${
                  on ? 'border-navy bg-navy text-white' : 'border-line bg-white text-navy hover:bg-bg'
                }`}
              >
                {label(section)}
                <span className={`rounded-full px-1.5 text-[11px] font-semibold normal-case ${bad ? 'bg-bad text-white' : on ? 'bg-white/20' : 'bg-bg text-muted'}`}>{bad || count}</span>
              </button>
            );
          })}
        </div>
        <Dropdown
          label={t.sections.add}
          size="sm"
          value=""
          onChange={addSection}
          options={SectionSuggestions.filter((x) => !sections.includes(x)).map((x) => ({ value: x, label: x }))}
          placeholder={`+ ${t.sections.add}`}
          noMatchesLabel={noMatches}
          resetAfterChoice
          hideLabel
          className="w-full sm:w-[220px]"
        />
      </div>

      <div role="tabpanel" aria-label={label(current)} className="flex flex-col gap-2">
        {own.length === 0 && <p className="rounded-[12px] bg-bg px-4 py-3 text-sm text-muted">{lines.length ? t.sections.empty : t.parts.empty}</p>}
        {own.map((line, i) => {
          const previous = own[i - 1];
          const canOr = !!previous && !isUnchecked(line.type) && !isUnchecked(previous.type);
          const or = canOr && line.join === 'or';
          return (
            <div key={line.key} className="flex flex-col gap-2">
              {previous && (
                <JoinMark or={or}>
                  <button
                    type="button"
                    disabled={!canOr}
                    onClick={() => onChange(line.key, { join: or ? 'and' : 'or' })}
                    title={canOr ? t.join.toggle : t.join.alone}
                    className={`${joinClass(or)} inline-flex min-h-7 items-center gap-1 px-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 disabled:cursor-default enabled:hover:ring-1 enabled:hover:ring-navy/30`}
                  >
                    {or ? t.join.or : t.join.and}
                    {canOr && <AdminIcon name="rotate" size={10} />}
                  </button>
                </JoinMark>
              )}
              <LineCard
                line={line}
                first={i === 0}
                last={i === own.length - 1}
                open={open === line.key}
                onOpen={() => setOpen(open === line.key ? null : line.key)}
                t={t}
                noMatches={noMatches}
                subjectOptions={subjectOptions}
                subjectById={subjectById}
                problems={problemsOf(line)}
                onChange={(change) => onChange(line.key, change)}
                onRemove={() => onRemove(line.key)}
                onMove={(by) => onMove(line.key, by)}
                readLine={readLine}
                back={otherBack(line)}
              />
            </div>
          );
        })}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => onAdd(current)} className={buttonClass('secondary', 'sm')}>
            <IconText icon="plus">{format(t.sections.addLine, { section: label(current) })}</IconText>
          </button>
          {(own.length > 0 || current) &&
            (confirmRemove ? (
              <span role="alertdialog" aria-label={t.sections.remove} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-bad-soft px-3 py-1.5 text-[13px]">
                {format(t.sections.removeConfirm, { section: label(current), count: own.length })}
                <button type="button" onClick={() => setConfirmRemove(false)} className={buttonClass('secondary', 'sm')}>
                  {t.sections.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveSection(current);
                    setAdded((list) => list.filter((x) => x !== current));
                    setConfirmRemove(false);
                  }}
                  className={buttonClass('dangerSolid', 'sm')}
                >
                  {t.sections.yes}
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmRemove(true)} className={`${buttonClass('ghost', 'sm')} text-bad-ink hover:bg-bad-soft`}>
                <IconText icon="trash">{format(t.sections.removeButton, { section: label(current) })}</IconText>
              </button>
            ))}
        </div>
      </div>
    </section>
  );
}

interface LineProps {
  line: EditorLine;
  first: boolean;
  last: boolean;
  open: boolean;
  onOpen: () => void;
  t: Texts;
  noMatches: string;
  subjectOptions: DropdownOption[];
  subjectById: ReadonlyMap<string, EditorSubject>;
  problems: LineProblem[];
  onChange: (change: Partial<EditorLine>) => void;
  onRemove: () => void;
  onMove: (by: -1 | 1) => void;
  /** What a sentence checks (kind and values), read the same way as filling from ePanduan. */
  readLine: (text: string, section: string) => Partial<EditorLine>;
  /** "Translate from …", when the line was written in the other language only. */
  back?: React.ReactNode;
}

/**
 * One line, shown as on the official page (the sentence, and what the system checks). Opened, it is written the way
 * the official text phrases it: "Gred [C] bagi matapelajaran [Bahasa Melayu]", "[2] Gred [C] dalam mana-mana
 * matapelajaran", "BAND [1.0] dalam MUET", with the official sentence kept underneath.
 */
function LineCard({ line, first, last, open, onOpen, t, noMatches, subjectOptions, subjectById, problems, onChange, onRemove, onMove, readLine, back }: LineProps) {
  const nec = useContext(NecFields);
  const bad = problems.length > 0;
  const [textBefore, setTextBefore] = useState(line.text);
  const [offerRead, setOfferRead] = useState(false);
  const sentenceRef = useRef<HTMLTextAreaElement>(null);
  // A line just added (or opened while still empty) starts with its sentence ready to type.
  useEffect(() => {
    if (open && !line.text) sentenceRef.current?.focus();
    // When the line opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const unchecked = isUnchecked(line.type);
  const summary = lineSummary(line, (id) => (id && subjectById.get(id)?.label) || '?', t, nec.name);
  const p = t.phrase;
  const gradeSubject = line.type === 'min_grade' ? line.subjectId : line.subjectIds[0];
  const grades = gradesFor(gradeSubject ? subjectById.get(gradeSubject)?.qualification : undefined);
  const word = (text: string) => <span className="text-sm text-navy">{text}</span>;
  const gradeDropdown = (
    <Dropdown
      label={t.grade}
      size="sm"
      value={line.grade ?? ''}
      onChange={(grade) => onChange({ grade })}
      options={grades.map((g) => ({ value: g, label: g }))}
      placeholder={t.grade}
      noMatchesLabel={noMatches}
      searchable={false}
      invalid={problems.includes('gradeRequired')}
      hideLabel
      className="w-[96px]"
    />
  );
  const numberInput = (label: string, value: string, change: (v: string) => void, problem: LineProblem, width = 'w-20') => (
    <input
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value)}
      inputMode="decimal"
      maxLength={6}
      aria-invalid={problems.includes(problem) || undefined}
      className={`${width} rounded-[10px] border bg-white px-3 py-2 text-center text-sm font-semibold outline-none focus:ring-2 focus:ring-navy/15 ${problems.includes(problem) ? 'border-bad' : 'border-[#9aa3b2]'}`}
    />
  );
  const action = (label: string, onClick: () => void, children: React.ReactNode, { disabled = false, danger = false } = {}) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex size-9 items-center justify-center rounded-[8px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 disabled:opacity-30 lg:size-8 ${danger ? 'text-bad-ink hover:bg-bad-soft' : 'text-navy hover:bg-bg'}`}
    >
      {children}
    </button>
  );

  return (
    <div className={`rounded-[12px] border transition-colors duration-150 ${bad ? 'border-bad/60 bg-bad-soft/50' : open ? 'border-navy/40 bg-bg/60' : 'border-line hover:border-navy/30'}`}>
      <div className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-start sm:gap-2">
        {/* What the system checks first (that is what decides "eligible"), the official sentence under it. */}
        <button type="button" onClick={onOpen} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-2.5 rounded-[8px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50">
          <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${bad ? 'bg-bad text-white' : unchecked ? 'bg-idle-soft text-idle-ink' : 'bg-ok-soft text-ok-ink'}`}>
            <AdminIcon name={bad ? 'alert' : unchecked ? 'info' : 'check'} size={11} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="break-words text-sm font-semibold leading-snug">{unchecked ? line.text || t.line.noText : summary}</span>
            <span className="break-words text-[13px] leading-relaxed text-muted">{unchecked ? summary : line.text || t.line.noText}</span>
            {bad && <span className="text-[12px] font-medium text-bad-ink">{problems.map((x) => t.problems[x]).join(' ')}</span>}
          </span>
        </button>
        <span className="flex shrink-0 items-center self-end sm:self-start">
          {action(open ? t.line.done : t.line.edit, onOpen, <AdminIcon name={open ? 'check' : 'pencil'} size={15} />)}
          {action(t.line.up, () => onMove(-1), <AdminIcon name="arrowLeft" size={15} className="rotate-90" />, { disabled: first })}
          {action(t.line.down, () => onMove(1), <AdminIcon name="arrowRight" size={15} className="rotate-90" />, { disabled: last })}
          {action(t.line.remove, onRemove, <AdminIcon name="trash" size={15} />, { danger: true })}
        </span>
      </div>
      {open && (
        <div className="flex flex-col gap-4 border-t border-line px-3 py-3">
          {/* The sentence first: typed or pasted as on ePanduan, it fills the kind and values below when left. */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <label htmlFor={`sentence-${line.key}`} className="text-sm font-semibold">
                {t.line.sentence}
                <span aria-hidden className="ml-0.5 text-bad">*</span>
              </label>
              <InfoTip text={t.line.sentenceHint} />
            </div>
            <textarea
              id={`sentence-${line.key}`}
              aria-required
              ref={sentenceRef}
              value={line.text}
              onChange={(e) => onChange({ text: e.target.value })}
              onFocus={() => setTextBefore(line.text)}
              onBlur={(e) => {
                // The textarea's own value: the line's props may not have caught up with the last keystroke yet.
                const text = e.currentTarget.value;
                if (text.trim() === textBefore.trim() || text.trim().length < 2) return;
                // A new or unfinished line takes what the sentence says; a finished one offers it instead.
                if (!textBefore.trim() || bad || line.type === 'note') onChange({ text, ...readLine(text, line.section) });
                else setOfferRead(true);
              }}
              rows={2}
              maxLength={1500}
              aria-invalid={problems.includes('textRequired') || undefined}
              placeholder={t.line.sentencePlaceholder}
              className={`field-sizing-content min-h-[64px] w-full rounded-[10px] border bg-white px-3 py-2 text-sm font-normal leading-relaxed text-navy outline-none focus:border-navy focus:ring-2 focus:ring-navy/15 ${problems.includes('textRequired') ? 'border-bad' : 'border-[#9aa3b2]'}`}
            />
            {back}
          </div>
          {offerRead && (
            <p className="flex flex-wrap items-center gap-2 rounded-[12px] bg-warn-soft px-3 py-2 text-[13px]">
              <AdminIcon name="info" size={16} className="shrink-0" />
              <span className="flex-1">{t.line.changedSentence}</span>
              <button
                type="button"
                onClick={() => {
                  onChange({ text: line.text, ...readLine(line.text, line.section) });
                  setOfferRead(false);
                }}
                className={buttonClass('secondary', 'sm')}
              >
                {t.line.readAgain}
              </button>
            </p>
          )}
          {/* Plain names with an example each, so the kind is chosen by what the sentence says. */}
          <Dropdown
              label={t.typeLabel}
              value={line.type}
              onChange={(x) => onChange({ type: x as EditorLine['type'], join: isUnchecked(x as EditorLine['type']) ? 'and' : line.join })}
              options={EditorRuleTypes.map((x) => ({ value: x, label: t.kinds[x], detail: t.kindExamples[x] }))}
              placeholder={t.typeLabel}
              noMatchesLabel={noMatches}
              searchable={false}
            />

          {unchecked && (
            <p className="flex items-start gap-2 rounded-[12px] bg-bg px-3 py-2.5 text-[13px] text-muted">
              <AdminIcon name="info" size={16} className="mt-0.5 shrink-0" />
              {line.type === 'declaration' ? p.declarationHint : p.noteHint}
            </p>
          )}
          {!unchecked && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">{p.title}</p>
              {/* Written as the official text phrases it. */}
              <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-dashed border-navy/25 bg-white px-3 py-3">
                {line.type === 'min_grade' && (
                  <>
                    {word(p.grade)}
                    {gradeDropdown}
                    {word(p.forSubject)}
                    <Dropdown
                      label={t.chooseSubject}
                      size="sm"
                      value={line.subjectId ?? ''}
                      onChange={(subjectId) => onChange({ subjectId })}
                      options={subjectOptions}
                      placeholder={t.searchSubject}
                      noMatchesLabel={noMatches}
                      invalid={problems.includes('subjectRequired')}
                      hideLabel
                      className="min-w-[220px] flex-1"
                    />
                  </>
                )}
                {line.type === 'subjects_from_list' && (
                  <>
                    {word(p.grade)}
                    {gradeDropdown}
                    {word(p.in)}
                    {numberInput(t.line.count, line.count, (count) => onChange({ count }), 'countRange', 'w-16')}
                    {word(p.subjectsFollowing)}
                  </>
                )}
                {line.type === 'min_credits' && (
                  <>
                    {numberInput(t.line.credits, line.value, (value) => onChange({ value }), 'creditsRange', 'w-16')}
                    {word(p.grade)}
                    {gradeDropdown}
                    {word(p.anySubject)}
                  </>
                )}
                {line.type === 'min_cgpa' && (
                  <>
                    {word(p.cgpa)}
                    {numberInput(t.types.min_cgpa, line.value, (value) => onChange({ value }), 'cgpaRange')}
                  </>
                )}
                {line.type === 'related_field' && <>{word(p.fieldBefore)}</>}
                {line.type === 'min_muet' && (
                  <>
                    {word(p.muetBefore)}
                    {numberInput(t.line.band, line.value, (value) => onChange({ value }), 'muetRange', 'w-16')}
                    {word(p.muetAfter)}
                  </>
                )}
              </div>
              {line.type === 'subjects_from_list' && (
                <div className="flex flex-col gap-2 pl-1">
                  {line.subjectIds.length > 0 && (
                    <ul className="flex flex-col gap-1">
                      {line.subjectIds.map((sid) => (
                        <li key={sid} className="flex items-center gap-2 text-[13px]">
                          <span aria-hidden className="text-muted">–</span>
                          <span className="flex-1">{subjectById.get(sid)?.label ?? sid}</span>
                          <button
                            type="button"
                            onClick={() => onChange({ subjectIds: line.subjectIds.filter((x) => x !== sid) })}
                            aria-label={`${t.line.remove}: ${subjectById.get(sid)?.label ?? ''}`}
                            className="rounded-md p-1 text-muted hover:bg-bad-soft hover:text-bad-ink"
                          >
                            <AdminIcon name="x" size={14} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Dropdown
                    label={t.line.subjects}
                    size="sm"
                    value=""
                    onChange={(subjectId) => subjectId && !line.subjectIds.includes(subjectId) && onChange({ subjectIds: [...line.subjectIds, subjectId] })}
                    options={subjectOptions.filter((o) => !line.subjectIds.includes(o.value))}
                    placeholder={t.line.addSubject}
                    noMatchesLabel={noMatches}
                    invalid={problems.includes('subjectsRequired')}
                    resetAfterChoice
                    hideLabel
                  />
                </div>
              )}
              {line.type === 'related_field' && (
                <div className="flex flex-col gap-2 pl-1">
                  {line.necCodes.length > 0 && (
                    <ul className="flex flex-col gap-1">
                      {line.necCodes.map((code) => (
                        <li key={code} className="flex items-center gap-2 text-[13px]">
                          <span aria-hidden className="text-muted">–</span>
                          <span className="flex-1">{nec.name(code)}</span>
                          <button
                            type="button"
                            onClick={() => onChange({ necCodes: line.necCodes.filter((x) => x !== code) })}
                            aria-label={`${t.line.remove}: ${nec.name(code)}`}
                            className="rounded-md p-1 text-muted hover:bg-bad-soft hover:text-bad-ink"
                          >
                            <AdminIcon name="x" size={14} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Dropdown
                    label={t.line.necFields}
                    size="sm"
                    value=""
                    onChange={(code) => code && !line.necCodes.includes(code) && onChange({ necCodes: [...line.necCodes, code] })}
                    options={nec.options.filter((o) => !line.necCodes.includes(o.value))}
                    placeholder={t.line.addNec}
                    noMatchesLabel={noMatches}
                    invalid={problems.includes('necRequired')}
                    resetAfterChoice
                    info={t.line.necHint}
                  />
                </div>
              )}
              {/* What the line asks of a student, in plain words, as students will read it. */}
              <p className="flex items-start gap-2 rounded-[12px] bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
                <AdminIcon name="checkCircle" size={16} className="mt-0.5 shrink-0" />
                <span>
                  <span className="font-semibold">{p.preview}</span> {lineSummary(line, (id) => (id && subjectById.get(id)?.label) || '?', t, nec.name)}
                </span>
              </p>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
