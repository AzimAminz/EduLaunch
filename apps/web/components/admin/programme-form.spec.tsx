import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '@/dictionaries/ms.json';

const updateProgramme = vi.fn();
const lookupEpanduanProgramme = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/ms/admin' }));
vi.mock('@/lib/admin/actions', () => ({
  createProgramme: vi.fn(),
  updateProgramme: (...args: unknown[]) => updateProgramme(...args),
  lookupEpanduanProgramme: (...args: unknown[]) => lookupEpanduanProgramme(...args),
}));
vi.mock('@/lib/admin/programme-text-actions', () => ({ suggestText: vi.fn() }));

const { ProgrammeForm } = await import('./programme-form');
const f = ms.admin.programmeForm;
// jsdom has no layout, so it has no scrolling either.
Element.prototype.scrollIntoView = vi.fn();

const values = {
  id: 'p1', name: 'Diploma Ujian', studyLevel: 'degree', institutionId: 'i1', durationSemesters: 8, fieldIds: [], programCode: 'XX1234567',
  internalCode: null, faculty: null, necCode: null, studyMode: null, campuses: [], hasInterview: false, isStem: false, isTvet: false,
  bumiputeraOnly: false, jointDegree: false, feeder: false, careers: [], fees: null, note: null, sourceUrl: null,
};
type Props = Parameters<typeof ProgrammeForm>[0];
const show = (over: Partial<Props> = {}) =>
  render(
    <ProgrammeForm
      locale="ms" t={ms.admin} levels={ms.levels} noMatches="-" institutions={[{ value: 'i1', label: 'Universiti Ujian' }]} fields={[]} necFields={[]}
      mode="change" values={values as never} routeNames={ms.requirements.routes} cancelHref="/ms/admin"
      admission={{ entryRouteRows: [{ entryRoute: 'stpm', sourceCategory: 'stpm:S' }, { entryRoute: 'stpm', sourceCategory: 'stpm:A' }], averageMerit: null }}
      // The name already has its translation, so saving does not stop to ask for one.
      texts={[{ part: 'name', source: values.name, sourceLanguage: 'ms', translated: 'Test Diploma', status: 'approved' }] as never}
      {...over}
    />,
  );
const next = () => userEvent.click(screen.getByRole('button', { name: f.steps.next }));
const merit = () => screen.getByRole('textbox', { name: f.merit });
const year = () => screen.getByRole('textbox', { name: f.meritYear });
const sent = () => updateProgramme.mock.calls.at(-1)![1] as FormData;

describe('ProgrammeForm', () => {
  beforeEach(() => {
    updateProgramme.mockReset().mockResolvedValue({});
    lookupEpanduanProgramme.mockReset().mockResolvedValue({ status: 'not_found' });
  });

  it('does not go on with an average merit that has no year, and says so', async () => {
    show({ openAt: 'merit' });
    await userEvent.type(merit(), '83.29');
    await next();
    expect(year()).toBeInvalid();
    await userEvent.type(year(), '2026');
    // Put right, the message goes without another press.
    expect(year()).toBeValid();
    await next();
    await userEvent.click(screen.getByRole('button', { name: f.saveChange }));
    await waitFor(() => expect(updateProgramme).toHaveBeenCalled());
    expect(sent().get('averageMerit')).toBe('83.29');
    expect(sent().get('meritYear')).toBe('2026');
  });

  it.each(['83..2', '832.9'])('refuses %s as an average merit', async (typed) => {
    show({ openAt: 'merit' });
    await userEvent.type(merit(), typed);
    await userEvent.type(year(), '2026');
    await next();
    expect(merit()).toBeInvalid();
  });

  it('takes a comma as the decimal point', async () => {
    show({ openAt: 'merit' });
    await userEvent.type(merit(), '83,29');
    expect(merit()).toHaveValue('83.29');
  });

  it('keeps the candidate categories of a route switched off and on again', async () => {
    const { container } = show({ openAt: 'merit' });
    const route = screen.getByRole('button', { name: ms.requirements.routes.stpm });
    await userEvent.click(route);
    await userEvent.click(route);
    expect([...container.querySelectorAll<HTMLInputElement>('input[name=entryRouteRows]')].map((x) => x.value).sort()).toEqual(['stpm|stpm:A', 'stpm|stpm:S']);
  });

  it('sends a career that was typed but not added yet', async () => {
    show({ openAt: 'careers' });
    await userEvent.type(screen.getByRole('textbox', { name: f.careers }), 'Juruaudio');
    await userEvent.click(screen.getByRole('button', { name: f.saveChange }));
    await waitFor(() => expect(updateProgramme).toHaveBeenCalled());
    expect(sent().getAll('careers')).toEqual(['Juruaudio']);
  });

  it('shows the busy sign on the button pressed last', async () => {
    updateProgramme.mockResolvedValueOnce({ error: 'generic' });
    show({ openAt: 'sourceUrl' });
    await userEvent.click(screen.getByRole('button', { name: f.savePublish }));
    await screen.findByText(ms.admin.errors.generic);
    let finish: (state: object) => void = () => {};
    updateProgramme.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const save = screen.getByRole('button', { name: f.saveChange });
    const idle = screen.getByRole('button', { name: f.savePublish }).innerHTML;
    await userEvent.click(save);
    expect(screen.getByRole('button', { name: f.savePublish }).innerHTML).toBe(idle);
    await act(async () => finish({}));
  });

  it('points out ePanduan merit when only the year differs', async () => {
    lookupEpanduanProgramme.mockResolvedValue({
      status: 'found', institutionId: null,
      programme: { code: 'XX1234567', name: values.name, institutionName: '', year: 2026, merit: 80, level: 'degree', levelText: '', studyMode: null, durationSemesters: 8, necCode: null, necName: null, hasInterview: false, isStem: false, isTvet: false, bumiputeraOnly: false, feeder: false, jointDegree: false, isNew: false, note: null, campuses: [], careers: null, fees: null, routes: ['stpm'], categories: [], sourceUrl: null },
    });
    show({ openAt: 'merit', admission: { entryRouteRows: [{ entryRoute: 'stpm', sourceCategory: null }], averageMerit: { intakeYear: 2025, value: 80 } } });
    expect(await screen.findByText('80 (2026)')).toBeInTheDocument();
  });
});
