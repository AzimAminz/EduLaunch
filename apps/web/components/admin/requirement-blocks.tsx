import type { ReactNode } from 'react';
import type { TextBlock } from '@/lib/admin/epanduan-text';

type Item = Extract<TextBlock, { kind: 'item' }>;

/** "SPM", "STPM", "MUET": the heading the lines under it belong to. */
export function SectionLabel({ children }: { children: string }) {
  return <p className="mt-1 self-start rounded-[6px] bg-navy px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">{children}</p>;
}

/** DAN or ATAU between two lines; ATAU stands out, because it changes what a student must have. */
export function JoinMark({ or, children }: { or: boolean; children: ReactNode }) {
  const line = `h-px flex-1 ${or ? 'bg-warn/50' : 'bg-line'}`;
  return (
    <div role="separator" className="flex items-center gap-2 py-0.5">
      <span className={line} />
      {children}
      <span className={line} />
    </div>
  );
}

export const joinClass = (or: boolean) => `rounded-full px-2 text-[11px] font-bold leading-5 ${or ? 'bg-yellow text-navy' : 'bg-idle-soft text-idle-ink'}`;

/**
 * Requirement text as blocks a person can scan: section labels (SPM, STPM, MUET), one row per requirement, subject
 * lists as chips, and DAN / ATAU as dividers. `action` adds something to the end of a row (the editor's "Add").
 */
export function RequirementBlocks({ blocks, action, empty }: { blocks: TextBlock[]; action?: (item: Item, index: number) => ReactNode; empty: string }) {
  if (blocks.length === 0) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {blocks.map((block, i) => {
        if (block.kind === 'heading') return <SectionLabel key={i}>{block.text}</SectionLabel>;
        if (block.kind === 'join') {
          const or = block.text === 'ATAU';
          return (
            <JoinMark key={i} or={or}>
              <span className={joinClass(or)}>{block.text}</span>
            </JoinMark>
          );
        }
        return (
          <div key={i} className="flex items-start gap-2 py-1">
            <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-navy/50" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="break-words text-[13px] leading-relaxed">{block.text}</p>
              {block.subjects.length > 0 && (
                <ul className="flex flex-wrap gap-1">
                  {block.subjects.map((s) => (
                    <li key={s} className="rounded-[8px] bg-idle-soft px-2 py-0.5 text-[12px] text-idle-ink">
                      {s}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {action?.(block, i)}
          </div>
        );
      })}
    </div>
  );
}
