import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ms from '../../dictionaries/ms.json';
import { WhatIf } from './what-if';

const tryGrades = vi.fn<(...args: unknown[]) => Promise<{ status: 'eligible' }>>(async () => ({ status: 'eligible' }));
vi.mock('@/lib/recommendation/actions', () => ({ tryGrades: (...args: unknown[]) => tryGrades(...args) }));

describe('WhatIf', () => {
  it('sends only the changed grades and shows the outcome', async () => {
    render(<WhatIf programId="p1" grades={[{ subjectId: 'm', grade: 'C', scale: 'spm' }, { subjectId: 'bm', grade: 'B', scale: 'spm' }]} subjectNames={{ m: 'Matematik', bm: 'Bahasa Melayu' }} t={ms.eligibility} />);
    const check = screen.getByRole('button', { name: 'Semak' });
    expect(check).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Matematik'), { target: { value: 'B' } });
    fireEvent.click(check);
    expect(await screen.findByText('Dengan gred ini: Anda memenuhi syarat')).toBeInTheDocument();
    expect(tryGrades).toHaveBeenCalledWith('p1', [{ subjectId: 'm', grade: 'B' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Set semula' }));
    expect(screen.getByLabelText('Matematik')).toHaveValue('C');
  });
});
