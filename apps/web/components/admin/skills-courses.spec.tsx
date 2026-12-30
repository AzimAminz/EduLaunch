import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ms from '@/dictionaries/ms.json';
import type { Dictionary } from '@/lib/i18n/locale';
import { SkillsCourses } from './skills-courses';

const { placeSkillsCourse, readSkillsList, relateSkillsCourse } = vi.hoisted(() => ({ placeSkillsCourse: vi.fn(), readSkillsList: vi.fn(), relateSkillsCourse: vi.fn() }));
vi.mock('@/lib/admin/skills-actions', () => ({ placeSkillsCourse, readSkillsList, relateSkillsCourse }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const admin = (ms as unknown as Dictionary).admin;
const groups = [{ name: 'Pengkomputeran', fields: [{ key: 'computer_science', name: 'Sains Komputer' }, { key: 'software_engineering', name: 'Kejuruteraan Perisian' }, { key: 'data_ai', name: 'Sains Data' }] }];
const courses = [
  { kind: 'programme' as const, name: 'Diploma Sains Komputer', levels: [], centres: 0, field: 'computer_science', method: null, related: ['software_engineering'], relatedMethod: 'ai' as const },
  { kind: 'course' as const, name: 'Dandanan Rambut', levels: [2], centres: 5, field: null, method: 'ai' as const, related: [], relatedMethod: null },
];
const row = (name: string) => within(screen.getByText(name).closest('li')!);

beforeEach(() => {
  vi.clearAllMocks();
  relateSkillsCourse.mockResolvedValue({ ok: true });
  render(<SkillsCourses locale="ms" courses={courses} groups={groups} t={admin.skills} paging={admin.pagination} />);
});

it('takes a related field away and adds one, without offering those it has', async () => {
  const diploma = row('Diploma Sains Komputer');
  fireEvent.click(diploma.getByRole('button', { name: 'Buang Kejuruteraan Perisian daripada Diploma Sains Komputer' }));
  await waitFor(() => expect(relateSkillsCourse).toHaveBeenCalledWith('ms', { kind: 'programme', name: 'Diploma Sains Komputer', fields: [] }));
  // A diploma takes its own field from its NEC code: only the related ones are chosen here.
  const add = await waitFor(() => {
    const select = diploma.getByRole<HTMLSelectElement>('combobox');
    expect(select.disabled).toBe(false);
    return select;
  });
  expect([...add.options].map((o) => o.value)).toEqual(['', 'data_ai']);
  fireEvent.change(add, { target: { value: 'data_ai' } });
  await waitFor(() => expect(relateSkillsCourse).toHaveBeenLastCalledWith('ms', { kind: 'programme', name: 'Diploma Sains Komputer', fields: ['software_engineering', 'data_ai'] }));
});

it('asks for no related field where no field fits, and does not say it waits for the AI', () => {
  const course = row('Dandanan Rambut');
  expect(course.getAllByRole('combobox')).toHaveLength(1);
  expect(course.queryByText(admin.skills.waiting)).toBeNull();
});
