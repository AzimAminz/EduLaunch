import type { ReactNode } from 'react';
import { AdminIcon } from './icons';

export type StepState = 'done' | 'current' | 'todo' | 'bad';
export interface Step {
  title: string;
  state: StepState;
  body?: ReactNode;
  action?: ReactNode;
}

const DOT: Record<StepState, string> = {
  done: 'bg-ok text-white',
  current: 'bg-navy text-white ring-4 ring-navy/10',
  todo: 'border border-line bg-white text-muted',
  bad: 'bg-bad text-white',
};

/**
 * Where a programme import stands, as numbered steps (read the source, check what changed, drafts made): one row on
 * wide screens, a column on phones. The current step stands out; each step may carry one action.
 */
export function ImportSteps({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol aria-label={label} className="grid gap-4 md:grid-cols-3 md:gap-3">
      {steps.map((step, i) => (
        <li key={step.title} aria-current={step.state === 'current' ? 'step' : undefined} className="flex min-w-0 gap-3 md:flex-col md:gap-2.5">
          <div className="flex flex-col items-center gap-1 md:flex-row md:gap-2">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold tabular-nums ${DOT[step.state]}`}>
              {step.state === 'done' ? <AdminIcon name="check" size={15} /> : step.state === 'bad' ? <AdminIcon name="alert" size={15} /> : i + 1}
            </span>
            {i < steps.length - 1 && <span aria-hidden className={`w-px flex-1 md:h-px md:w-auto ${step.state === 'done' ? 'bg-ok/50' : 'bg-line'}`} />}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1 md:pr-3">
            <p className={`text-sm font-semibold ${step.state === 'todo' ? 'text-muted' : ''}`}>{step.title}</p>
            {step.body && <div className="flex flex-col gap-1 text-[13px] text-muted">{step.body}</div>}
            {step.action && <div className="pt-1">{step.action}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
