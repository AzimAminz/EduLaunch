import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import en from '@/dictionaries/en.json';

const chooseEducationLevel = vi.fn();
const previewEducationLevel = vi.fn();
vi.mock('@/lib/auth/actions', () => ({
  chooseEducationLevel: (...args: unknown[]) => chooseEducationLevel(...args),
  previewEducationLevel: (...args: unknown[]) => previewEducationLevel(...args),
}));

const { EducationLevelEditor } = await import('./education-level-editor');

const baseProps = {
  locale: 'en' as const,
  title: en.profile.levelTitle,
  description: en.profile.levelHint,
  onboarding: en.onboarding,
  errors: en.auth.errors,
  qualifications: en.higher.qualifications,
  history: en.academic.history,
  savedLabel: en.profile.levelSaved,
  labels: en.profile.levelEditor,
};

describe('EducationLevelEditor', () => {
  beforeEach(() => {
    chooseEducationLevel.mockReset();
    previewEducationLevel.mockReset();
  });

  it('shows Education level and Qualification separately in read-only mode', () => {
    render(
      <EducationLevelEditor
        {...baseProps}
        initial={{ level: 'after_preu', formYear: null, higherQualification: 'stpm' }}
      />,
    );
    expect(screen.getByText('Education level', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(en.onboarding.levels.after_preu.title)).toBeInTheDocument();
    expect(screen.getByText('Qualification', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(en.higher.qualifications.stpm)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('disables Save changes when unchanged or incomplete, and selects qualification inline', async () => {
    render(
      <EducationLevelEditor
        {...baseProps}
        initial={{ level: 'after_spm', formYear: null, higherQualification: null }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const saveBtn = screen.getByRole('button', { name: 'Save changes' });
    expect(saveBtn).toBeDisabled();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Education level/ }), 'after_preu');
    expect(saveBtn).toBeDisabled();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Qualification/ }), 'diploma');
    expect(saveBtn).toBeEnabled();
  });

  it('saves directly when no records would be deleted and returns to view mode', async () => {
    previewEducationLevel.mockResolvedValue({ remove: [] });
    chooseEducationLevel.mockResolvedValue({ savedAt: Date.now() });
    render(
      <EducationLevelEditor
        {...baseProps}
        initial={{ level: 'after_spm', formYear: null, higherQualification: null }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Education level/ }), 'after_preu');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Qualification/ }), 'diploma');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByText(en.higher.qualifications.diploma)).toBeInTheDocument();
    expect(screen.getByText(en.profile.levelSaved)).toBeInTheDocument();
  });

  it('opens a confirmation modal only when records would be deleted', async () => {
    previewEducationLevel.mockResolvedValue({
      remove: [{ id: 'rec-1', qualification: 'spm', kind: 'actual', examYear: 2025, formLevel: null, status: 'confirmed' }],
    });
    chooseEducationLevel.mockResolvedValue({ savedAt: Date.now() });
    render(
      <EducationLevelEditor
        {...baseProps}
        initial={{ level: 'after_spm', formYear: null, higherQualification: null }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Education level/ }), 'form1_3');
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('alertdialog', { name: en.onboarding.dialog.removeTitle });
    expect(dialog).toHaveTextContent('2025');
    expect(chooseEducationLevel).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: en.onboarding.dialog.confirm }));
    expect(chooseEducationLevel).toHaveBeenCalledTimes(1);
  });
});
