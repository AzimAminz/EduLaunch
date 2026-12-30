import { beforeEach, expect, it, vi } from 'vitest';

const { saveRoadmap } = vi.hoisted(() => ({ saveRoadmap: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../profile/api', () => ({ saveRoadmap }));
vi.mock('../supabase/server', () => ({ getAccessToken: async () => 'token' }));
import { chooseField, chooseGoal } from './actions';

beforeEach(() => vi.clearAllMocks());

it('saves the field, the route and the career the student picked', async () => {
  expect(await chooseGoal({ field: 'chemistry', route: 'foundation', end: 'degree', career: 'Ahli Kimia' })).toEqual({ ok: true });
  expect(saveRoadmap).toHaveBeenCalledWith('token', [{ type: 'route', label: 'foundation' }, { type: 'route', label: 'degree' }, { type: 'field', label: 'chemistry' }, { type: 'career', label: 'Ahli Kimia' }]);
});

it('saves no career when none is picked, and nothing for a field that does not exist', async () => {
  await chooseGoal({ field: 'chemistry', route: 'diploma', end: 'diploma', career: null });
  expect(saveRoadmap).toHaveBeenLastCalledWith('token', [{ type: 'route', label: 'diploma' }, { type: 'field', label: 'chemistry' }]);
  expect(await chooseGoal({ field: 'nope', route: 'foundation', end: 'degree' })).toEqual({ ok: false });
  expect(saveRoadmap).toHaveBeenCalledTimes(1);
});

it('saves a field alone, dropping the route and career of the one before', async () => {
  expect(await chooseField('nursing')).toEqual({ ok: true });
  expect(saveRoadmap).toHaveBeenLastCalledWith('token', [{ type: 'field', label: 'nursing' }]);
  expect(await chooseField('nope')).toEqual({ ok: false });
});
