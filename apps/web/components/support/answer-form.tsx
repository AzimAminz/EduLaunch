'use client';

import { useState, useTransition } from 'react';
import { toast } from '@/components/admin/toast';
import { IconText, buttonClass, fieldClass } from '@/components/admin/ui';
import { useFormAction } from '@/components/ui/use-form-action';
import type { Dictionary } from '@/lib/i18n/locale';
import { answerQuestion, takeQuestion, type AdminTicketState } from '@/lib/engagement/ticket-actions';

type T = Dictionary['admin']['support'];

/** "Take it": marks the question as handled by this admin. */
export function TakeButton({ id, t }: { id: string; t: T }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => setFailed(!(await takeQuestion(id)).ok))} className={buttonClass('secondary', 'sm')}>
        <IconText icon="users" busy={pending}>
          {t.take}
        </IconText>
      </button>
      {failed && (
        <span role="alert" className="text-[12px] text-bad-ink">
          {t.errors.generic}
        </span>
      )}
    </span>
  );
}

/** The answer the student will read; sending it closes the question and notifies them. */
export function AnswerForm({ id, t }: { id: string; t: T }) {
  const [state, onSubmit, pending] = useFormAction<AdminTicketState>(async (previous, form) => {
    const result = await answerQuestion(previous, form);
    if (!result.error) toast(t.sent);
    return result;
  }, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t.reply}</span>
        <textarea name="reply" required minLength={5} maxLength={2000} rows={5} placeholder={t.replyPlaceholder} className={fieldClass} />
      </label>
      {state.error && !pending && (
        <p role="alert" className="text-[13px] text-bad-ink">
          {t.errors[state.error]}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${buttonClass('primary')} sm:self-end`}>
        <IconText icon="send" busy={pending}>
          {pending ? t.sending : t.answer}
        </IconText>
      </button>
    </form>
  );
}
