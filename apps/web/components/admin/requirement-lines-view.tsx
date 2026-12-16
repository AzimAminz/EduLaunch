import type { ReactNode } from 'react';
import type { RequirementPart } from '@edulaunch/contracts';
import type { AdminRule } from '@/lib/admin/api';
import { isUnchecked, lineSummary, linesFromRules, type EditorLine } from '@/lib/admin/requirement-form';
import type { Dictionary } from '@/lib/i18n/locale';
import { AdminIcon } from './icons';
import { JoinMark, SectionLabel, joinClass } from './requirement-blocks';

const PARTS: RequirementPart[] = ['general', 'special'];

/**
 * Stored requirement lines, read only: Syarat Am and Syarat Khas, lines under their SPM / STPM / MUET headings,
 * DAN / ATAU between them. What the system checks comes first, the official sentence under it.
 */
export function RequirementLinesView({ rules, ...view }: { rules: AdminRule[] } & Omit<LinesViewProps, 'lines'>) {
  return <LinesView lines={linesFromRules(rules)} {...view} />;
}

interface LinesViewProps {
  lines: EditorLine[];
  subjectNames: ReadonlyMap<string, string>;
  necName?: (code: string) => string;
  /** Shows an official sentence in the language being read. */
  word?: (text: string) => ReactNode;
  /** A section heading in that language. */
  heading?: (text: string) => string;
  t: Dictionary['admin']['requirement'];
}

/** The same view for lines being edited (the editor's last step). */
export function LinesView({ lines, subjectNames, necName, word = (text) => text.replace('[Contoh]', '').trim(), heading = (text) => text, t }: LinesViewProps) {
  const name = (id: string | null) => (id && subjectNames.get(id)) || '?';
  return (
    <div className="grid items-start gap-3 xl:grid-cols-2">
      {PARTS.map((part) => {
        const own = lines.filter((l) => l.part === part);
        return (
          <section key={part} className="flex min-w-0 flex-col gap-1.5 rounded-[12px] border border-line bg-white p-4">
            <h4 className="text-[13px] font-semibold">{t.parts[part]}</h4>
            {own.length === 0 && <p className="text-[13px] text-muted">{t.parts.none}</p>}
            {own.map((line, i) => {
              const previous = own[i - 1];
              const or = !!previous && line.join === 'or' && !isUnchecked(line.type) && !isUnchecked(previous.type);
              const free = isUnchecked(line.type);
              const sentence = word(line.text);
              return (
                <div key={line.key} className="flex flex-col gap-1.5">
                  {previous && (
                    <JoinMark or={or}>
                      <span className={joinClass(or)}>{or ? t.join.or : t.join.and}</span>
                    </JoinMark>
                  )}
                  {line.section && line.section !== previous?.section && <SectionLabel>{heading(line.section)}</SectionLabel>}
                  <div className="flex items-start gap-2.5 py-1">
                    <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${free ? 'bg-idle-soft text-idle-ink' : 'bg-ok-soft text-ok-ink'}`}>
                      <AdminIcon name={free ? 'info' : 'check'} size={11} />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="break-words text-[13px] font-semibold leading-relaxed">{free ? sentence : lineSummary(line, name, t, necName)}</div>
                      <div className="break-words text-[12px] leading-relaxed text-muted">{free ? lineSummary(line, name, t, necName) : sentence}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
