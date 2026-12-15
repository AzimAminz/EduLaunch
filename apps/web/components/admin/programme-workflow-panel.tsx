'use client';

import Link from 'next/link';
import { useState } from 'react';
import { decideProgramme, type AdminFormState } from '@/lib/admin/actions';
import type { Workflow, WorkflowAction } from '@/lib/admin/programme-workflow';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { FormAlert } from '@/components/auth/fields';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon, type AdminIconName } from './icons';
import { Menu, menuItemClass } from './menu';
import { Stepper } from './stepper';
import { Toast } from './toast';
import { Callout, IconText, IconTile, TONE_SOFT, buttonClass, fieldClass, focusRing, type Tone } from './ui';

interface PanelProps {
  locale: Locale;
  programmeId: string;
  workflow: Workflow;
  /** The message for this state, already filled in (for example with the return reason). */
  message: string;
  /** Opens the edit page (shown only when this admin may edit now). */
  editHref: string;
  /** What is still missing, while the programme is not live yet; each opens the place that fills it. */
  ready: Array<{ label: string; ok: boolean; href: string | null }>;
  /** How many requirement versions a delete would remove with the programme. */
  requirementCount: number;
  /** Requirement drafts of a published programme (students do not see them yet), and whether the reader publishes them at once. */
  draftRequirements?: { count: number; superAdmin: boolean };
  /** Where to go after a delete: the programme's institution, or the programme list. */
  backHref: string;
  t: Dictionary['admin'];
}

const ICON: Record<WorkflowAction, AdminIconName> = {
  edit: 'pencil',
  submit: 'send',
  withdraw: 'undo',
  approve: 'checkCircle',
  return: 'undo',
  discard: 'x',
  archive: 'archive',
  reopen: 'rotate',
  delete: 'trash',
  unpublish: 'undo',
};

/** The risky or rare actions live in the "⋯" menu, away from the main one. */
const IN_MENU = new Set<WorkflowAction>(['discard', 'archive', 'delete', 'unpublish']);

const LOOK: Record<Workflow['message'], { tone: Tone; icon: AdminIconName }> = {
  draftMine: { tone: 'idle', icon: 'pencil' },
  draftOther: { tone: 'idle', icon: 'pencil' },
  returned: { tone: 'bad', icon: 'undo' },
  reviewMine: { tone: 'info', icon: 'clock' },
  reviewOther: { tone: 'info', icon: 'eye' },
  reviewSuper: { tone: 'info', icon: 'eye' },
  published: { tone: 'ok', icon: 'check' },
  changeDraft: { tone: 'warn', icon: 'pencil' },
  changeReturned: { tone: 'bad', icon: 'undo' },
  changeReviewMine: { tone: 'info', icon: 'clock' },
  changeReviewOther: { tone: 'info', icon: 'eye' },
  changeReviewSuper: { tone: 'info', icon: 'eye' },
  archived: { tone: 'idle', icon: 'archive' },
};

/**
 * Where the programme stands and what to do next, in one strip: the state's mark, the three steps, one sentence, and
 * the actions with the main one filled. Rare and risky actions are in the "⋯" menu and ask to confirm first.
 */
export function ProgrammeWorkflowPanel({ locale, programmeId, workflow, message, editHref, ready, requirementCount, draftRequirements, backHref, t }: PanelProps) {
  const a = t.programme.act;
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(decideProgramme, {});
  // What the dialog asks about stays set while it closes, so its text does not vanish mid-animation.
  const [asking, setAsking] = useState<'return' | 'discard' | 'archive' | 'delete' | 'unpublish' | null>(null);
  const [open, setOpen] = useState(false);
  // Which button was pressed, so only that one shows the spinner (and the toast names what was done).
  const [pressed, setPressed] = useState<keyof typeof t.programme.doneToast | null>(null);
  const ask = (action: NonNullable<typeof asking>) => {
    setAsking(action);
    if (action !== 'delete') setPressed(action);
    setOpen(true);
  };
  // After an action succeeds the programme moves on, so the dialog closes.
  const [seenSave, setSeenSave] = useState(state.savedAt);
  if (state.savedAt !== seenSave) {
    setSeenSave(state.savedAt);
    setOpen(false);
  }
  const formId = `workflow-${programmeId}`;
  const change = workflow.track === 'change';
  const steps = change ? t.programme.steps.change : t.programme.steps.new;
  const look = LOOK[workflow.message];

  const label = (action: WorkflowAction): string => {
    switch (action) {
      case 'edit':
        return change ? a.editChange : a.edit;
      case 'submit':
        return workflow.message === 'returned' || workflow.message === 'changeReturned' ? a.resubmit : change ? a.submitChange : a.submit;
      case 'approve':
        return change ? a.approveChange : a.approve;
      default:
        return a[action];
    }
  };
  const shown = workflow.actions.filter((action) => !IN_MENU.has(action));
  const more = workflow.actions.filter((action) => IN_MENU.has(action));
  // One filled button: a draft's is "send" once there is nothing left to fill in, "edit" until then.
  const main = workflow.message === 'draftMine' && ready.some((x) => !x.ok) && shown.includes('edit') ? 'edit' : shown[0];
  const ordered = [...shown].sort((x, y) => Number(x === main) - Number(y === main));

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={look.icon} tone={look.tone} />
          <div className="flex min-w-0 flex-col gap-1.5">
            {workflow.track !== 'none' && <Stepper labels={steps} step={workflow.step} label={steps.join(' → ')} />}
            <p className={`max-w-[68ch] text-sm ${workflow.track === 'none' ? 'py-2.5 font-medium' : 'text-muted'}`}>{message}</p>
          </div>
        </div>
        <form id={formId} onSubmit={onSubmit} className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={programmeId} />
          <input type="hidden" name="back" value={backHref} />
          {/* Only while the dialog is open, so a plain button's own action is never shadowed by an old question. */}
          {open && asking && <input type="hidden" name="action" value={asking} />}
          {ordered.map((action) => {
            const style = `${buttonClass(action === main ? 'primary' : 'secondary')} max-sm:flex-1`;
            if (action === 'edit') {
              return (
                <Link key={action} href={editHref} className={style}>
                  <IconText icon="pencil">{label(action)}</IconText>
                </Link>
              );
            }
            if (action === 'return') {
              return (
                <button key={action} type="button" onClick={() => ask(action)} className={style}>
                  <IconText icon={ICON[action]}>{label(action)}</IconText>
                </button>
              );
            }
            return (
              <button key={action} type="submit" name="action" value={action} disabled={pending} onClick={() => setPressed(action as typeof pressed)} className={style}>
                <IconText icon={ICON[action]} busy={pending && pressed === action}>
                  {label(action)}
                </IconText>
              </button>
            );
          })}
          {more.length > 0 && (
            <Menu label={t.moreActions}>
              {more.map((action) => (
                <button key={action} type="button" role="menuitem" onClick={() => ask(action as NonNullable<typeof asking>)} className={menuItemClass(true)}>
                  <IconText icon={ICON[action]}>{label(action)}</IconText>
                </button>
              ))}
            </Menu>
          )}
        </form>
      </div>

      {ready.length > 0 && (
        <ul className="flex flex-wrap gap-2 border-t border-line pt-3">
          {ready.map((x) => {
            const look = `inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${x.ok ? TONE_SOFT.ok : TONE_SOFT.warn}`;
            const inner = (
              <>
                <AdminIcon name={x.ok ? 'check' : 'alert'} size={13} />
                {x.label}
              </>
            );
            return (
              <li key={x.label}>
                {x.href && !x.ok ? (
                  <Link href={x.href} className={`${look} hover:underline ${focusRing}`}>
                    {inner}
                    <AdminIcon name="chevronRight" size={12} />
                  </Link>
                ) : (
                  <span className={look}>{inner}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!open && <FormAlert>{!pending && state.error ? t.errors[state.error] : undefined}</FormAlert>}
      {!pending && state.alongside && state.alongside.failed > 0 && (
        <Callout tone="warn" role="status">
          {format(t.programme.alongside.failed, { n: state.alongside.failed })}
        </Callout>
      )}
      <Toast showKey={pending ? undefined : state.savedAt}>
        {[pressed ? t.programme.doneToast[pressed] : '', state.alongside && state.alongside.done > 0 ? format(t.programme.alongside[state.alongside.action], { n: state.alongside.done }) : ''].filter(Boolean).join(' ')}
      </Toast>

      {workflow.message === 'published' && draftRequirements && draftRequirements.count > 0 && (
        <Callout
          tone="warn"
          icon="eyeOff"
          action={
            <button type="submit" form={formId} name="action" value="requirements" disabled={pending} onClick={() => setPressed('requirements')} className={buttonClass('primary', 'sm')}>
              <IconText icon={draftRequirements.superAdmin ? 'check' : 'send'} busy={pending && pressed === 'requirements'}>
                {format(draftRequirements.superAdmin ? t.programme.alongside.publish : t.programme.alongside.send, { n: draftRequirements.count })}
              </IconText>
            </button>
          }
        >
          {format(t.programme.alongside.pending, { n: draftRequirements.count })}
        </Callout>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        alert={asking !== 'return'}
        busy={pending}
        tone={asking === 'return' ? 'warn' : 'danger'}
        icon={asking ? <AdminIcon name={ICON[asking]} size={20} /> : null}
        title={asking ? label(asking) : ''}
        description={
          asking === 'return'
            ? undefined
            : asking === 'discard'
              ? a.discardConfirm
              : asking === 'delete'
                ? format(a.deleteConfirm, { count: requirementCount })
                : asking === 'unpublish'
                  ? a.unpublishConfirm
                  : t.programme.actions.archiveHint
        }
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={buttonClass('secondary')} data-autofocus={asking !== 'return' || undefined}>
              {t.programme.actions.cancel}
            </button>
            {/* The dialog sits outside the form (a portal), so the button names the form it sends. */}
            <button type="submit" form={formId} disabled={pending} className={buttonClass(asking === 'return' ? 'primary' : 'dangerSolid')}>
              <IconText icon={asking === 'return' ? 'send' : asking ? ICON[asking] : 'check'} busy={pending}>
                {asking === 'return' ? t.requirement.review.send : asking === 'discard' ? a.discardYes : asking === 'delete' ? a.deleteYes : asking === 'unpublish' ? a.unpublishYes : t.programme.actions.confirmArchive}
              </IconText>
            </button>
          </>
        }
      >
        <FormAlert>{!pending && state.error ? t.errors[state.error] : undefined}</FormAlert>
        {asking === 'return' && (
          <div className="flex flex-col gap-2">
            <label htmlFor="return-reason" className="text-sm font-semibold">
              {t.programme.actions.reasonLabel}
            </label>
            <textarea
              id="return-reason"
              name="reason"
              form={formId}
              required
              minLength={5}
              maxLength={1000}
              rows={4}
              placeholder={t.programme.actions.reasonPlaceholder}
              className={fieldClass}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
