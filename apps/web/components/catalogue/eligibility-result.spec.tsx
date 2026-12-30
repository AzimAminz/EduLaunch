import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ms from '../../dictionaries/ms.json';
import { EligibilityResult } from './eligibility-result';
import type { EligibilityAnswer } from '@/lib/recommendation/api';

vi.mock('@/lib/recommendation/actions', () => ({ tryGrades: vi.fn() }));

const names = new Map([
  ['bm', 'Bahasa Melayu'],
  ['m', 'Matematik'],
  ['f', 'Fizik'],
  ['s', 'Sains'],
]);
const show = (answer: EligibilityAnswer) => render(<EligibilityResult locale="ms" answer={answer} subjectNames={names} t={ms.eligibility} routeNames={ms.requirements.routes} />);

const checked: Extract<EligibilityAnswer, { state: 'checked' }> = {
  state: 'checked',
  toConfirm: [],
  improve: [{ subjectId: 'm', from: 'C+', to: 'B' }],
  grades: [{ subjectId: 'm', grade: 'C+', scale: 'spm' }],
  entryRoute: 'spm',
  status: 'almost',
  isTargetBased: true,
  generalOnly: false,
  groups: [
    { passed: true, rules: [{ type: 'min_grade', subjectId: 'bm', required: 'C', actual: 'B', passed: true }] },
    { passed: false, rules: [{ type: 'min_grade', subjectId: 'm', required: 'B', actual: 'C+', passed: false }] },
    {
      passed: true,
      rules: [
        { type: 'min_grade', subjectId: 'f', required: 'C', actual: 'B', passed: true },
        { type: 'min_grade', subjectId: 's', required: 'C', actual: null, passed: false },
      ],
    },
  ],
};

describe('EligibilityResult', () => {
  it('shows the outcome for the student route, each requirement, and the target label', () => {
    show(checked);
    expect(screen.getByText('Hampir layak')).toBeInTheDocument();
    expect(screen.getByText('Berdasarkan gred sasaran anda, bukan keputusan sebenar.')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]!).getByText('Bahasa Melayu: perlu C, anda B')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Matematik: perlu B, anda C+')).toBeInTheDocument();
    expect(within(items[2]!).getByText('Salah satu daripada:')).toBeInTheDocument();
    // No "update results" button here: the check reads the profile, which is edited from the profile page.
    expect(screen.queryByRole('link', { name: 'Kemas kini keputusan' })).not.toBeInTheDocument();
  });

  it('names the grades that would make the student eligible, or says raising grades is not enough', () => {
    const { unmount } = show(checked);
    expect(screen.getByText('Gred yang membawa anda kepada layak')).toBeInTheDocument();
    expect(screen.getByText(/Jika anda mencapai sasaran ini/)).toBeInTheDocument();
    expect(screen.getByText(/Matematik: C\+ →/)).toBeInTheDocument();
    unmount();
    show({ ...checked, improve: null });
    expect(screen.getByText(/Menaikkan gred sahaja tidak mencukupi/)).toBeInTheDocument();
  });

  it('asks for results when none are confirmed', () => {
    show({ state: 'no_results', entryRoute: 'spm', missing: 'grades' });
    expect(screen.getByText(/laluan Lepasan SPM/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Isi keputusan saya' })).toBeInTheDocument();
  });

  it('explains a missing route and unverified requirements without guessing', () => {
    const { unmount } = show({ state: 'no_route', routes: ['spm'], askUniversity: false });
    expect(screen.getByText(/Syarat yang ada: Lepasan SPM/)).toBeInTheDocument();
    unmount();
    const aLevel = show({ state: 'no_route', routes: ['stpm'], askUniversity: true });
    expect(screen.getByText(/Semak dengan universiti/)).toBeInTheDocument();
    aLevel.unmount();
    show({ state: 'no_requirement' });
    expect(screen.getByText(/belum disahkan/)).toBeInTheDocument();
  });

  it('has no "update" button when the student is eligible', () => {
    show({ ...checked, status: 'eligible', isTargetBased: false });
    expect(screen.getByText('Anda memenuhi syarat')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Kemas kini keputusan' })).not.toBeInTheDocument();
  });

  it('never says "you meet the requirements" when only Syarat Am was checked', () => {
    show({ ...checked, entryRoute: 'diploma', status: 'eligible', isTargetBased: false, generalOnly: true });
    expect(screen.getByText('Syarat am dipenuhi, semak Syarat Khas dengan universiti')).toBeInTheDocument();
    expect(screen.getByText(/belum bermakna anda layak/)).toBeInTheDocument();
    expect(screen.queryByText('Anda memenuhi syarat')).not.toBeInTheDocument();
  });

  it('keeps a missed general requirement as missed, and promises the general requirements only', () => {
    show({ ...checked, entryRoute: 'diploma', isTargetBased: false, generalOnly: true });
    expect(screen.getByText('Hampir layak')).toBeInTheDocument();
    expect(screen.getByText('Gred yang memenuhi syarat am')).toBeInTheDocument();
  });
});
