import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  AdminApiError: class extends Error {
    constructor(readonly status: number, readonly code: string) { super(code); }
  },
  createProgramme: vi.fn(), updateProgramme: vi.fn(), setEntryRoutes: vi.fn(), setAverageMerit: vi.fn(), recordAverageMerit: vi.fn(), createInstitution: vi.fn(),
  publishProgrammes: vi.fn(), readSpecialRequirements: vi.fn(), keepTranslations: vi.fn(),
}));
vi.mock('./api', () => api);
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
// As in Next.js, a redirect stops the action by throwing.
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));
vi.mock('../supabase/server', () => ({ getAccount: async () => ({ role: 'admin' }), getAccessToken: async () => 'token' }));
vi.mock('./epanduan-updates', () => ({ markInstitutionSeen: vi.fn() }));
vi.mock('./catalogue-data', () => ({ loadCatalogueData: vi.fn() }));
vi.mock('../catalogue/api', () => ({ getReferenceData: vi.fn() }));

const { createProgramme, saveInstitution, updateProgramme } = await import('./actions');

const form = (over: Record<string, string> = {}) => {
  const data = new FormData();
  const all = { locale: 'ms', id: 'p1', name: 'Diploma Ujian', programCode: 'XX1234567', admission: '1', averageMerit: '', meritYear: '', ...over };
  for (const [k, v] of Object.entries(all)) data.set(k, v);
  return data;
};

describe('saving the programme form', () => {
  beforeEach(() => {
    for (const x of Object.values(api)) if (vi.isMockFunction(x)) x.mockReset().mockResolvedValue(undefined);
    api.createProgramme.mockResolvedValue({ id: 'new1' });
    api.publishProgrammes.mockResolvedValue({ published: ['p1'], failed: [], requirements: 0, requirementsLeft: 0 });
  });

  it.each([
    ['83.29', '', 'meritYear'],
    ['83.29', '26', 'meritYear'],
    ['120', '2026', 'averageMerit'],
    ['83..2', '2026', 'averageMerit'],
  ])('saves nothing and names the field for merit "%s", year "%s"', async (averageMerit, meritYear, field) => {
    const state = await updateProgramme({}, form({ averageMerit, meritYear }));
    expect(Object.keys(state.fieldErrors ?? {})).toEqual([field]);
    expect(api.updateProgramme).not.toHaveBeenCalled();
  });

  it('saves the average merit with its year', async () => {
    await expect(updateProgramme({}, form({ averageMerit: '83.29', meritYear: '2026' }))).rejects.toThrow('redirect /ms/admin/program/p1');
    expect(api.setAverageMerit).toHaveBeenCalledWith('token', 'p1', { intakeYear: 2026, value: 83.29 });
  });

  it('takes the average merit off when it was cleared', async () => {
    await expect(updateProgramme({}, form({ meritYear: '2026' }))).rejects.toThrow('redirect');
    expect(api.setAverageMerit).toHaveBeenCalledWith('token', 'p1', null);
  });

  it('says why when the programme was saved but could not be published', async () => {
    api.publishProgrammes.mockResolvedValue({ published: [], failed: [{ id: 'p1', code: 'conflict' }], requirements: 0, requirementsLeft: 0 });
    expect(await updateProgramme({}, form({ intent: 'publish' }))).toEqual({ error: 'conflict' });
  });

  it('opens the new programme for editing when its routes or merit could not be saved', async () => {
    api.setEntryRoutes.mockRejectedValue(new api.AdminApiError(503, 'service_unavailable'));
    await expect(createProgramme({}, form({ institutionId: 'i1', studyLevel: 'degree' }))).rejects.toThrow('redirect /ms/admin/program/new1/sunting?medan=merit&separa=1');
  });
});

describe('adding an institution from ePanduan', () => {
  it.each([
    ['FB', 'polytechnic'],
    ['FC', 'community_college'],
    ['OP', 'mara_college'],
  ])('takes the type of %s from its code and opens its import', async (epanduanCode, type) => {
    api.createInstitution.mockReset().mockResolvedValue({ id: 'i1' });
    await expect(saveInstitution({}, form({ id: '', name: 'Kolej', epanduanCode }))).rejects.toThrow('redirect /ms/admin/institusi/i1?tab=import');
    expect(api.createInstitution).toHaveBeenCalledWith('token', expect.objectContaining({ type, epanduanCode }));
  });
});
