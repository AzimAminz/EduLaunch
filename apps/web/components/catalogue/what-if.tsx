'use client';

import { useState, useTransition } from 'react';
import { GradeScales } from '@edulaunch/contracts';
import { tryGrades, type WhatIfResult } from '@/lib/recommendation/actions';
import { format, type Dictionary } from '@/lib/i18n/locale';

interface WhatIfProps {
  programId: string;
  grades: Array<{ subjectId: string; grade: string; scale: string }>;
  subjectNames: Record<string, string>;
  t: Dictionary['eligibility'];
}

const STATUS_STYLE = { eligible: 'bg-mint', general_only: 'bg-blue', almost: 'bg-cream', not_yet: 'bg-red/10' } as const;

/** "What if I get B in Mathematics?": the student changes grades and the service checks again. Nothing is saved. */
export function WhatIf({ programId, grades, subjectNames, t }: WhatIfProps) {
  const own = Object.fromEntries(grades.map((g) => [g.subjectId, g.grade]));
  const [tried, setTried] = useState<Record<string, string>>(own);
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [pending, start] = useTransition();
  const changed = grades.filter((g) => tried[g.subjectId] !== g.grade);

  const check = () =>
    start(async () => {
      setResult(await tryGrades(programId, changed.map((g) => ({ subjectId: g.subjectId, grade: tried[g.subjectId]! }))));
    });

  return (
    <details className="group rounded-[12px] border border-line px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">{t.whatIf.title}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-muted">{t.whatIf.intro}</p>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
          {grades.map((g) => (
            <label key={g.subjectId} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">{subjectNames[g.subjectId] ?? g.subjectId}</span>
              <select
                value={tried[g.subjectId]}
                onChange={(e) => {
                  setTried({ ...tried, [g.subjectId]: e.target.value });
                  setResult(null);
                }}
                className={`h-10 w-20 shrink-0 rounded-[10px] border px-2 ${tried[g.subjectId] !== g.grade ? 'border-navy font-semibold' : 'border-line'}`}
              >
                {((GradeScales as Record<string, readonly string[]>)[g.scale] ?? [g.grade]).map((letter) => (
                  <option key={letter} value={letter}>
                    {letter}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={check} disabled={pending || changed.length === 0} className="h-10 rounded-[10px] bg-navy px-4 font-semibold text-white hover:bg-navy/90 disabled:opacity-50">
            {pending ? t.whatIf.checking : t.whatIf.check}
          </button>
          {changed.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTried(own);
                setResult(null);
              }}
              className="h-10 px-2 font-semibold text-muted hover:text-navy"
            >
              {t.whatIf.reset}
            </button>
          )}
        </div>
        <div aria-live="polite">
          {result && 'status' in result && <p className={`rounded-[10px] px-3 py-2 font-semibold text-navy ${STATUS_STYLE[result.status]}`}>{format(t.whatIf.result, { status: t.status[result.status] })}</p>}
          {result && 'error' in result && <p role="alert">{t.whatIf.error}</p>}
        </div>
      </div>
    </details>
  );
}
