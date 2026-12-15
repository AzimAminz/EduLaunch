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
import { Toast } from './toast';
import { Callout, IconText, IconTile, TONE_SOFT, buttonClass, focusRing, type Tone } from './ui';

interface PanelProps {
  locale: Locale;
  programmeId: string;
  workflow: Workflow;
  /** Opens the edit page (shown only when this admin may edit now). */
  editHref: string;
  /** What is still missing, while the programme is not live yet; each opens the place that fills it. */
  ready: Array<{ label: string; ok: boolean; href: string | null }>;
  /** How many requirement versions a delete would remove with the programme. */
  requirementCount: number;
  /** Requirement drafts of a published programme, which students do not see yet. */
  draftRequirements: number;
  /** Where to go after a delete: the programme's institution, or the programme list. */
  backHref: string;
  t: Dictionary['admin'];
}

const ICON: Record<WorkflowAction, AdminIconName> = {
  publish: 'checkCircle',
  edit: 'pencil',
  discard: 'x',
  archive: 'archive',
  reopen: 'rotate',
  delete: 'trash',
  unpublish: 'undo',
};

/** The risky or rare actions live in the "⋯" menu, away from the main one. */
const IN_MENU = new Set<WorkflowAction>(['discard', 'archive', 'delete', 'unpublish']);

const LOOK: Record<Workflow['message'], { tone: Tone; icon: AdminIconName }> = {
  draft: { tone: 'idle', icon: 'pencil' },
  published: { tone: 'ok', icon: 'check' },
  change: { tone: 'warn', icon: 'pencil' },
  archived: { tone: 'idle', icon: 'archive' },
};

/**
 * Where the programme stands and what to do next, in one strip: the state's mark, one sentence, and the
 * actions with the main one filled. Rare and risky actions are in the "⋯" menu and ask to confirm first.
 */
export function ProgrammeWorkflowPanel({ locale, programmeId, workflow, editHref, ready, requirementCount, draftRequirements, backHref, t }: PanelProps) {
  const a = t.programme.act;
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(decideProgramme, {});
  // What the dialog asks about stays set while it closes, so its text does not vanish mid-animation.
  const [asking, setAsking] = useState<'discard' | 'archive' | 'delete' | 'unpublish' | null>(null);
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
  const change = workflow.message === 'change';
  const look = LOOK[workflow.message];

  const label = (action: WorkflowAction) => (change && action === 'edit' ? a.editChange : change && action === 'publish' ? a.publishChange : a[action]);
  const shown = workflow.actions.filter((action) => !IN_MENU.has(action));
  const more = workflow.actions.filter((action) => IN_MENU.has(action));
  // One filled button: a draft's is "publish" once there is nothing left to fill in, "edit" until then.
  const main = workflow.message === 'draft' && ready.some((x) => !x.ok) && shown.includes('edit') ? 'edit' : shown[0];
  const ordered = [...shown].sort((x, y) => Number(x === main) - Number(y === main));

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={look.icon} tone={look.tone} />
          <p className="max-w-[68ch] py-2.5 text-sm font-medium">{t.programme.workflow[workflow.message]}</p>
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
      {!pending && !!state.published?.requirementsLeft && (
        <Callout tone="warn" role="status">
          {format(t.programmes.publish.requirementsLeft, { n: state.published.requirementsLeft })}
        </Callout>
      )}
      <Toast showKey={pending ? undefined : state.savedAt}>
        {state.published?.requirements ? format(t.programme.alongside.published, { n: state.published.requirements }) : pressed ? t.programme.doneToast[pressed] : ''}
      </Toast>

      {workflow.message === 'published' && draftRequirements > 0 && (
        <Callout
          tone="warn"
          icon="eyeOff"
          action={
            <button type="submit" form={formId} name="action" value="publish" disabled={pending} onClick={() => setPressed('publish')} className={buttonClass('primary', 'sm')}>
              <IconText icon="check" busy={pending && pressed === 'publish'}>
                {format(t.programme.alongside.publish, { n: draftRequirements })}
              </IconText>
            </button>
          }
        >
          {format(t.programme.alongside.pending, { n: draftRequirements })}
        </Callout>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        alert
        busy={pending}
        tone="danger"
        icon={asking ? <AdminIcon name={ICON[asking]} size={20} /> : null}
        title={asking ? label(asking) : ''}
        description={
          asking === 'discard'
            ? a.discardConfirm
            : asking === 'delete'
                ? format(a.deleteConfirm, { count: requirementCount })
                : asking === 'unpublish'
                  ? a.unpublishConfirm
                  : t.programme.actions.archiveHint
        }
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={buttonClass('secondary')} data-autofocus>
              {t.programme.actions.cancel}
            </button>
            {/* The dialog sits outside the form (a portal), so the button names the form it sends. */}
            <button type="submit" form={formId} disabled={pending} className={buttonClass('dangerSolid')}>
              <IconText icon={asking ? ICON[asking] : 'check'} busy={pending}>
                {asking === 'discard' ? a.discardYes : asking === 'delete' ? a.deleteYes : asking === 'unpublish' ? a.unpublishYes : t.programme.actions.confirmArchive}
              </IconText>
            </button>
          </>
        }
      >
        <FormAlert>{!pending && state.error ? t.errors[state.error] : undefined}</FormAlert>
      </Modal>
    </section>
  );
}
