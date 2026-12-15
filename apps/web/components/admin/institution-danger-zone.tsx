'use client';

import { useState } from 'react';
import { deleteInstitution, type AdminFormState } from '@/lib/admin/actions';
import type { InstitutionDetail } from '@/lib/admin/api';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { FormAlert } from '@/components/auth/fields';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { Card, IconText, buttonClass, fieldClass } from './ui';

interface DangerZoneProps {
  locale: Locale;
  institution: Pick<InstitutionDetail, 'id' | 'name' | 'impact'>;
  /** What the admin types to confirm: the short name, or the name when there is none. */
  confirmationText: string;
  t: Dictionary['admin'];
}

/**
 * Deleting an institution removes everything under it. The admin sees what will go and types the
 * institution's short name before anything is deleted.
 */
export function InstitutionDangerZone({ locale, institution, confirmationText, t }: DangerZoneProps) {
  const d = t.institutions.danger;
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(deleteInstitution, {});

  const impact = institution.impact;
  const error = !pending && state.error ? t.errors[state.error] : undefined;
  const impactList = (
    <ul className="list-disc pl-5 text-sm">
      <li>{format(d.programmes, { count: impact.programmes, published: impact.published })}</li>
      {impact.requirements > 0 && <li>{format(d.requirements, { count: impact.requirements })}</li>}
      {impact.admissionStats > 0 && <li>{format(d.admissionStats, { count: impact.admissionStats })}</li>}
      {impact.pathways > 0 && <li>{format(d.pathways, { count: impact.pathways })}</li>}
      {impact.sources > 0 && <li>{format(d.sources, { count: impact.sources })}</li>}
    </ul>
  );

  // The button wakes up only when the name is typed exactly (letter case aside), as the server checks too.
  const matches = typed.trim().toLocaleLowerCase() === confirmationText.toLocaleLowerCase();

  return (
    <Card
      title={d.title}
      icon="trash"
      action={
        <button
          type="button"
          onClick={() => {
            setTyped('');
            setOpen(true);
          }}
          className={buttonClass('danger', 'sm')}
        >
          {d.button}
        </button>
      }
    >
      <p className="text-sm text-muted">{d.body}</p>

      <Modal open={open} onClose={() => setOpen(false)} alert busy={pending} tone="danger" icon={<AdminIcon name="trash" size={20} />} title={format(d.modalTitle, { name: institution.name })} description={impact.published > 0 ? format(d.studentsSee, { count: impact.published }) : d.irreversible}>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={institution.id} />
          <div className="flex flex-col gap-1.5 rounded-[12px] bg-bad-soft p-4 text-bad-ink">
            <p className="text-sm font-semibold">{d.willRemove}</p>
            {impactList}
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{format(d.typePrompt, { text: confirmationText })}</span>
            <input name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-autofocus className={fieldClass} />
          </label>
          <FormAlert>{error}</FormAlert>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={buttonClass('secondary')}>
              {d.cancel}
            </button>
            <button type="submit" disabled={pending || !matches} className={buttonClass('dangerSolid')}>
              <IconText icon="trash" busy={pending}>
                {d.deleteNow}
              </IconText>
            </button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
