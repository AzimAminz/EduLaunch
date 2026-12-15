'use client';

import { toast } from '@/components/admin/toast';
import { IconText, buttonClass } from '@/components/admin/ui';
import { useFormAction } from '@/components/ui/use-form-action';
import type { Dictionary } from '@/lib/i18n/locale';
import { markHandled, type HandledState } from '@/lib/site/contact-actions';

/** "Mark as answered", after the admin has replied to a contact message by e-mail. */
export function ContactHandled({ id, t }: { id: string; t: Dictionary['admin']['support']['contact'] & { generic: string } }) {
  const [state, onSubmit, pending] = useFormAction<HandledState>(async (previous, form) => {
    const result = await markHandled(previous, form);
    if (!result.error) toast(t.marked);
    return result;
  }, {});
  return (
    <form onSubmit={onSubmit} className="inline-flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={buttonClass('secondary')}>
        <IconText icon="check" busy={pending}>
          {pending ? t.marking : t.markHandled}
        </IconText>
      </button>
      {state.error && !pending && (
        <span role="alert" className="text-[12px] text-bad-ink">
          {state.error === 'taken' ? t.taken : t.generic}
        </span>
      )}
    </form>
  );
}
