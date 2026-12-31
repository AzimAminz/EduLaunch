'use client';

import Image from 'next/image';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { GradeScales, MeritSources, SpmStreams, cgpaMerit, diplomaMerit, isSpmUniversal, spmMerit, type SpmStream } from '@edulaunch/contracts';
import { Dropdown } from '@/components/ui/dropdown';
import { InfoTip } from '@/components/ui/info-tip';
import { Modal } from '@/components/ui/modal';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { SPM_STREAMS, isPackageSubject, isShortOfStem, startingStream } from '@/lib/merit/stream';

type T = Dictionary['meritLab'];

export interface LabSubject {
  /** The official (Malay) name, used to find the subject's type. */
  name: string;
  /** The name in the page language. */
  label: string;
}

interface Row extends LabSubject {
  grade: string;
  /** The grade as saved in the profile, to tell a simulation from the record. */
  saved: string | null;
}

/** Package subjects are listed ready to fill in when a stream has only this few (STEM A); others are found by typing. */
const MAX_LISTED = 4;
const UNIVERSAL: LabSubject[] = [
  { name: 'Bahasa Melayu', label: 'Bahasa Melayu' },
  { name: 'Bahasa Inggeris', label: 'Bahasa Inggeris' },
  { name: 'Matematik', label: 'Matematik' },
  { name: 'Sejarah', label: 'Sejarah' },
];
const ring = 'outline-none focus-visible:ring-2 focus-visible:ring-navy/50';
const box = `h-11 w-full min-w-0 rounded-[12px] border-[1.5px] px-3 text-[15px] ${ring}`;
const plain = 'border-[#8792a6] bg-white font-semibold text-navy';

/** A filled grade is coloured, so what is still empty stands out and strong or weak subjects are seen at a glance. */
function gradeLook(grade: string): string {
  if (!grade) return 'border-[#8792a6] bg-white text-muted';
  if (grade.startsWith('A')) return 'border-[#2f9e6a] bg-[#d3f3e1] font-bold text-[#0f4a2f]';
  if (grade.startsWith('B')) return 'border-[#3b6fd8] bg-[#dbe7ff] font-bold text-[#173a75]';
  if (grade.startsWith('C')) return 'border-[#c99700] bg-[#ffefb3] font-bold text-[#5c3b00]';
  return 'border-[#d24b45] bg-[#ffe0dc] font-bold text-[#7d1f1b]';
}

function StepTitle({ n, children }: { n: number; children: ReactNode }) {
  return (
    <span className="flex min-h-7 items-center gap-2 text-[15px] font-semibold">
      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-yellow text-[13px] font-bold">
        {n}
      </span>
      {children}
    </span>
  );
}

/**
 * Merit Lab: the student's merit worked out live from their results, with the official formula. Grades, the stream
 * and co-curricular marks can be changed to try "what if"; nothing here is saved to the profile.
 */
export function MeritLab({
  mode,
  basis,
  subjects,
  catalogue,
  cgpa,
  cocurricular,
  cookieName,
  t,
}: {
  mode: 'spm' | 'cgpa' | 'diploma';
  /** What the starting values come from. */
  basis: 'actual' | 'target' | 'none';
  /** The saved SPM grades (SPM mode). */
  subjects: Array<LabSubject & { grade: string }>;
  /** Every SPM subject, for "add a subject", with the other names that find it ("Add Maths"). */
  catalogue: Array<LabSubject & { keywords: string[] }>;
  cgpa: number | null;
  /** The co-curricular mark to start from (the one set here last time, or full marks). */
  cocurricular: number;
  /** Where the co-curricular mark is remembered, so programme pages use the same one. */
  cookieName: string;
  t: T;
}) {
  const start = (): Row[] => {
    const rows = subjects.map((s) => ({ ...s, saved: s.grade }));
    // The four universal subjects are always listed, so a missing one is plain to see.
    const missing = UNIVERSAL.filter((u) => !rows.some((r) => r.name.toLowerCase() === u.name.toLowerCase())).map((u) => ({
      ...u,
      label: catalogue.find((c) => c.name === u.name)?.label ?? u.label,
      grade: '',
      saved: null,
    }));
    // Universal subjects first, in their usual order (BM, BI, Mathematics, History), then the rest as saved.
    const order = (r: Row) => {
      const u = UNIVERSAL.findIndex((x) => x.name.toLowerCase() === r.name.toLowerCase());
      return u === -1 ? UNIVERSAL.length : u;
    };
    return [...missing, ...rows].sort((a, b) => order(a) - order(b));
  };
  const id = useId();
  const [rows, setRows] = useState<Row[]>(start);
  // The official stream for the subjects on the page, worked out again as they change, until the student tries another.
  const [ownStream, setOwnStream] = useState<SpmStream | null>(null);
  const taken = useMemo(() => rows.filter((r) => r.grade).map((r) => ({ subject: r.name, grade: r.grade })), [rows]);
  const autoStream = useMemo(() => startingStream(taken), [taken]);
  const stream = ownStream ?? autoStream;
  const [koko, setKokoState] = useState(cocurricular.toFixed(2));
  const setKoko = (value: string) => {
    setKokoState(value);
    const n = Number.parseFloat(value);
    // Remembered in this browser for a year; programme pages compare with the same mark.
    if (Number.isFinite(n)) document.cookie = `${cookieName}=${Math.min(Math.max(n, 0), 10).toFixed(2)}; path=/; max-age=31536000; samesite=lax`;
  };
  const [pngk, setPngk] = useState(cgpa === null ? '' : cgpa.toFixed(2));
  // The small "add a subject" form: open or not, and what is chosen in it so far.
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState({ name: '', grade: '' });
  const [removing, setRemoving] = useState<{ name: string; label: string } | null>(null);

  const kokoValue = Math.min(Math.max(Number.parseFloat(koko) || 0, 0), 10);
  const pngkValue = Math.min(Math.max(Number.parseFloat(pngk) || 0, 0), 4);
  const spm = useMemo(() => spmMerit(taken, stream, kokoValue), [taken, stream, kokoValue]);
  const merit = mode === 'spm' ? spm.merit : mode === 'cgpa' ? cgpaMerit(pngkValue, kokoValue).merit : diplomaMerit(pngkValue);
  const changed = mode === 'spm' ? stream !== autoStream || rows.some((r) => r.grade !== (r.saved ?? '')) : cgpa !== null && pngkValue !== cgpa;
  const label = changed || basis === 'none' ? t.basis.simulation : basis === 'actual' ? t.basis.actual : t.basis.target;

  // The order holds still while grades are filled in: saved subjects, then the listed package subjects, then added ones.
  const packageAll = catalogue.filter((c) => isPackageSubject(c.name, stream));
  // With no saved elective the page starts on STEM A; its subjects stay listed while the stream changes with each grade.
  const blank = !ownStream && startingStream(subjects.map((s) => ({ subject: s.name, grade: s.grade }))) === 'stem_a' && !subjects.some((s) => isPackageSubject(s.name, 'stem_a'));
  const ready = blank ? catalogue.filter((c) => isPackageSubject(c.name, 'stem_a')) : packageAll.length <= MAX_LISTED ? packageAll : [];
  const listed = ready.filter((c) => !subjects.some((x) => x.name === c.name));
  const shortOfStem = !ownStream && isShortOfStem(taken);
  const isListed = (name: string) => listed.some((c) => c.name === name);
  const others: Row[] = [
    ...rows.filter((r) => !isSpmUniversal(r.name) && r.saved !== null),
    ...listed.map((c) => rows.find((r) => r.name === c.name) ?? { name: c.name, label: c.label, grade: '', saved: null }),
    ...rows.filter((r) => !isSpmUniversal(r.name) && r.saved === null && !isListed(r.name)),
  ];
  const setGrade = (row: Row, grade: string) => setRows(rows.some((r) => r.name === row.name) ? rows.map((r) => (r.name === row.name ? { ...r, grade } : r)) : [...rows, { ...row, grade }]);
  const free = catalogue.filter((c) => !isSpmUniversal(c.name) && !others.some((r) => r.name === c.name));
  const add = () => {
    const subject = free.find((c) => c.name === pick.name);
    if (!subject || !pick.grade) return;
    setRows([...rows, { name: subject.name, label: subject.label, grade: pick.grade, saved: null }]);
    setAdding(false);
  };
  const labelOf = (name: string) => rows.find((r) => r.name === name)?.label ?? name;
  const names = (list: Array<{ subject: string }>) => list.map((x) => labelOf(x.subject)).join(', ');
  const parts: Array<{ label: string; subjects?: string; mark: string }> =
    mode === 'spm'
      ? [
          { label: t.part.universal, mark: `${spm.universal.mark.toFixed(2)} / 40` },
          { label: t.part.package, subjects: names(spm.package.subjects), mark: `${spm.package.mark.toFixed(2)} / 30` },
          { label: t.part.additional, subjects: names(spm.additional.subjects), mark: `${spm.additional.mark.toFixed(2)} / 10` },
          { label: t.academic, mark: `${spm.academic.toFixed(2)} / 90` },
          { label: t.cocurricular, mark: `${spm.cocurricular.toFixed(2)} / 10` },
        ]
      : mode === 'cgpa'
        ? [
            { label: t.academic, mark: `${cgpaMerit(pngkValue, kokoValue).academic.toFixed(2)} / 90` },
            { label: t.cocurricular, mark: `${kokoValue.toFixed(2)} / 10` },
          ]
        : [];

  const gradeField = (r: Row) => {
    const fieldId = `${id}-${r.name.replace(/\W+/g, '-')}`;
    return (
      <li key={r.name} className="flex min-w-0 flex-col justify-end gap-1">
        <span className="flex items-end justify-between gap-1">
          <label htmlFor={fieldId} className="min-w-0 text-[13px] font-medium leading-tight">
            {r.label}
          </label>
          {!isSpmUniversal(r.name) && !isListed(r.name) && (
            <button
              type="button"
              onClick={() => (r.grade ? setRemoving({ name: r.name, label: r.label }) : setRows(rows.filter((x) => x.name !== r.name)))}
              aria-label={format(t.remove, { subject: r.label })}
              className={`-my-1.5 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-[17px] leading-none text-muted hover:bg-bg hover:text-navy ${ring}`}
            >
              ×
            </button>
          )}
        </span>
        <select id={fieldId} value={r.grade} onChange={(e) => setGrade(r, e.target.value)} className={`${box} cursor-pointer ${gradeLook(r.grade)}`}>
          <option value="">{t.pickGrade}</option>
          {GradeScales.spm.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </li>
    );
  };
  const fields = 'grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4';
  // A single short field sits beside its title, so it takes one line.
  const line = 'flex items-center justify-between gap-3';
  const divided = 'flex flex-col gap-3 border-t border-line pt-4';
  const kokoField = (n: number) => (
    <div className={`${line} border-t border-line pt-4`}>
      <span className="flex items-center gap-1.5">
        <StepTitle n={n}>
          <label htmlFor={`${id}-koko`}>{t.cocurricular}</label>
        </StepTitle>
        <InfoTip text={t.cocurricularHint} />
      </span>
      <span className="w-[110px] shrink-0">
        <input id={`${id}-koko`} type="number" inputMode="decimal" min={0} max={10} step={0.01} value={koko} onChange={(e) => setKoko(e.target.value)} className={`${box} ${plain}`} />
      </span>
    </div>
  );

  return (
    // A column on a phone, so the merit can stay at the foot of the screen; two columns on a wide screen.
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-5">
      <section aria-label={mode === 'spm' ? t.gradesTitle : t.cgpaTitle} className="flex flex-col gap-4 rounded-[22px] bg-white p-4 sm:p-6">
        {mode === 'spm' ? (
          <>
            <div className={line}>
              <span className="flex shrink-0 items-center gap-1.5">
                <StepTitle n={1}>
                  <label htmlFor={`${id}-stream`}>{t.stream}</label>
                </StepTitle>
                <InfoTip text={t.streamHint[stream]} />
              </span>
              <span className="w-full min-w-0 max-w-[220px]">
                <select id={`${id}-stream`} value={stream} onChange={(e) => setOwnStream(e.target.value ? (e.target.value as SpmStream) : null)} className={`${box} ${plain} cursor-pointer truncate`}>
                  {SPM_STREAMS.map((s) => (
                    <option key={s} value={s}>
                      {t.streams[s]}
                    </option>
                  ))}
                  {ownStream && <option value="">{t.autoStream}</option>}
                </select>
              </span>
            </div>

            {shortOfStem && <p className="-mt-1 rounded-[12px] bg-cream px-3 py-2 text-[13px]">{t.shortOfStem}</p>}

            <div className={divided}>
              <h2>
                <StepTitle n={2}>{t.required}</StepTitle>
              </h2>
              <ul className={fields}>{rows.filter((r) => isSpmUniversal(r.name)).map(gradeField)}</ul>
            </div>

            <div className={divided}>
              <h2>
                <StepTitle n={3}>{t.others}</StepTitle>
              </h2>
              {others.length > 0 && <ul className={fields}>{others.map(gradeField)}</ul>}
              {free.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPick({ name: '', grade: '' });
                    setAdding(true);
                  }}
                  className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-blue px-5 text-[15px] font-semibold text-navy hover:brightness-95 sm:w-auto sm:self-start ${ring}`}
                >
                  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  {t.addSubject}
                </button>
              )}
            </div>
            {kokoField(4)}
          </>
        ) : (
          <>
            <div className={line}>
              <StepTitle n={1}>
                <label htmlFor={`${id}-cgpa`}>{t.cgpa}</label>
              </StepTitle>
              <span className="w-[110px] shrink-0">
                <input id={`${id}-cgpa`} type="number" inputMode="decimal" min={0} max={4} step={0.01} value={pngk} onChange={(e) => setPngk(e.target.value)} placeholder="3.50" className={`${box} ${plain}`} />
              </span>
            </div>
            {mode === 'cgpa' && kokoField(2)}
          </>
        )}
      </section>

      <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-4">
        <section className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-[22px] bg-yellow px-5 py-3 shadow-[0_8px_24px_rgb(20_39_71/0.18)] lg:static lg:p-6 lg:shadow-none">
          <div aria-live="polite" className="flex min-w-0 flex-col gap-0.5 lg:gap-1">
            <h2 className="text-[14px] font-semibold lg:text-[15px]">{basis === 'target' ? t.resultTitleTarget : t.resultTitle}</h2>
            <p className="text-[36px] font-bold leading-none tracking-[-0.02em] tabular-nums lg:text-[56px]">{merit.toFixed(2)}</p>
            <p className="text-[13px] font-medium">{label}</p>
          </div>
          <Image src="/illustrations/rimau-calculator.png" alt="" width={112} height={112} loading="eager" className="size-[72px] min-w-0 shrink object-contain lg:size-[112px]" />
        </section>

        <div className="flex flex-col gap-3 px-1 text-[13px]">
          {mode === 'spm' && spm.universal.missing.length > 0 && <p className="font-semibold">{t.missingUniversal}</p>}
          {mode === 'spm' && !shortOfStem && spm.package.subjects.length < SpmStreams[stream].count && <p className="font-semibold">{t.missingPackage}</p>}
          <p>{t.disclaimer}</p>
          <details>
            <summary className={`-my-2.5 inline-flex h-11 cursor-pointer list-none items-center rounded-[8px] font-semibold underline underline-offset-4 ${ring} [&::-webkit-details-marker]:hidden`}>{t.how}</summary>
            <div className="flex flex-col gap-3 pt-3">
              {basis !== 'none' && <p>{basis === 'target' ? t.fromTarget : t.fromActual}</p>}
              {parts.length > 0 && (
                <dl className="flex flex-col gap-2">
                  {parts.map((p) => (
                    <div key={p.label} className="flex items-baseline justify-between gap-4">
                      <dt className="min-w-0">
                        {p.label}
                        {p.subjects && <span className="block text-[12px] text-muted">{p.subjects}</span>}
                      </dt>
                      <dd className="shrink-0 font-semibold tabular-nums">{p.mark}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="text-[12px] leading-relaxed text-muted">
                {t.formula[mode]}{' '}
                <a href={mode === 'spm' ? MeritSources.spm : MeritSources.cgpa} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                  {t.source}
                </a>
                {' · '}
                {t.checked}
              </p>
            </div>
          </details>
        </div>
      </div>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title={t.addSubject}
        footer={
          <>
            <button type="button" onClick={() => setAdding(false)} className={`inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg ${ring}`}>
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={add}
              disabled={!pick.name || !pick.grade}
              className={`inline-flex h-11 items-center justify-center rounded-[12px] bg-navy px-6 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#e3e7ee] disabled:text-[#5b667a] ${ring}`}
            >
              {t.add}
            </button>
          </>
        }
      >
        {/* Takes the focus itself, so a phone keyboard does not cover the form before anything is tapped. */}
        <div data-autofocus tabIndex={-1} className="flex flex-col gap-4 outline-none">
          <Dropdown
            label={t.subject}
            size="sm"
            value={pick.name}
            onChange={(name) => setPick({ ...pick, name })}
            options={free.map((c) => ({ value: c.name, label: c.label, keywords: c.keywords }))}
            placeholder={t.pickSubject}
            noMatchesLabel={t.noMatches}
          />
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-new-grade`} className="text-sm font-semibold">
              {t.grade}
            </label>
            <select id={`${id}-new-grade`} value={pick.grade} onChange={(e) => setPick({ ...pick, grade: e.target.value })} className={`${box} cursor-pointer ${gradeLook(pick.grade)}`}>
              <option value="">{t.pickGrade}</option>
              {GradeScales.spm.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Modal>

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        alert
        tone="danger"
        title={t.confirmRemove.title}
        description={removing ? format(t.confirmRemove.body, { subject: removing.label }) : undefined}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        }
        footer={
          <>
            <button
              type="button"
              data-autofocus
              onClick={() => setRemoving(null)}
              className="inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50"
            >
              {t.confirmRemove.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                if (removing) setRows(rows.filter((x) => x.name !== removing.name));
                setRemoving(null);
              }}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#b33a35] px-4 text-sm font-semibold text-white hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {t.confirmRemove.confirm}
            </button>
          </>
        }
      />
    </div>
  );
}
