import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '@/dictionaries/ms.json';

const saveInstitution = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/admin/actions', () => ({ saveInstitution: (...args: unknown[]) => saveInstitution(...args) }));

const { AddInstitution } = await import('./add-institution');
const a = ms.admin.institutions.addPage;

const openList = async (taken: string[] = []) => {
  render(<AddInstitution locale="ms" t={ms.admin} noMatches="-" taken={taken} names={[]} />);
  await userEvent.click(screen.getByRole('button', { name: ms.admin.institutions.add }));
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${a.inEpanduan}`) }));
};

describe('AddInstitution', () => {
  beforeEach(() => saveInstitution.mockReset().mockResolvedValue({}));

  it.each([
    ['FB', 'Politeknik'],
    ['FC', 'Kolej Komuniti'],
    ['OP', 'Kolej MARA'],
  ] as const)('adds %s as one institution, without asking for a college or a type', async (code, name) => {
    await openList();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(a.manyColleges[code].slice(0, 40)) }));
    expect(screen.queryByRole('radio')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: a.saveAndImport }));
    await waitFor(() => expect(saveInstitution).toHaveBeenCalled());
    const sent = saveInstitution.mock.calls[0]![1] as FormData;
    expect([sent.get('name'), sent.get('epanduanCode')]).toEqual([name, code]);
  });

  it('cannot add Politeknik a second time', async () => {
    await openList(['FB']);
    const row = screen.getByRole('button', { name: new RegExp(a.manyColleges.FB.slice(0, 40)) });
    expect(row).toHaveProperty('disabled', true);
    expect(row.textContent).toContain(a.alreadyAdded);
  });
});
