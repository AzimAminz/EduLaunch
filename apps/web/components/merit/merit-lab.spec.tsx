import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '../../dictionaries/ms.json';
import { MeritLab } from './merit-lab';

const catalogue = [
  { name: 'Matematik Tambahan', label: 'Matematik Tambahan', keywords: ['Add Maths'] },
  { name: 'Biologi', label: 'Biologi', keywords: ['Biology'] },
  { name: 'Fizik', label: 'Fizik', keywords: ['Physics'] },
  { name: 'Kimia', label: 'Kimia', keywords: ['Chemistry'] },
  { name: 'Sains Komputer', label: 'Sains Komputer', keywords: ['Computer Science'] },
  { name: 'Reka Cipta', label: 'Reka Cipta', keywords: [] },
];
const lab = () =>
  render(<MeritLab mode="spm" basis="actual" subjects={[{ name: 'Bahasa Melayu', label: 'Bahasa Melayu', grade: 'A' }]} catalogue={catalogue} cgpa={null} cocurricular={10} cookieName="koko" t={ms.meritLab} />);
const merit = () => Number(screen.getByRole('heading', { name: 'Markah merit anda' }).nextElementSibling!.textContent);

describe('MeritLab', () => {
  it('adds a subject, found by its other name, together with its grade', async () => {
    lab();
    const before = merit();
    await userEvent.click(screen.getByRole('button', { name: 'Tambah subjek' }));
    const form = within(screen.getByRole('dialog', { name: 'Tambah subjek' }));
    const confirm = form.getByRole('button', { name: 'Tambah' });
    await userEvent.type(form.getByRole('combobox', { name: 'Subjek' }), 'computer{Enter}');
    // Both are needed: a subject without a grade would not count.
    expect(confirm).toBeDisabled();
    await userEvent.selectOptions(form.getByRole('combobox', { name: 'Gred' }), 'A');
    await userEvent.click(confirm);
    expect(screen.getByRole('combobox', { name: 'Sains Komputer' })).toHaveValue('A');
    expect(merit()).toBeGreaterThan(before);
  });

  it('adds nothing when the form is cancelled, and starts empty next time', async () => {
    lab();
    await userEvent.click(screen.getByRole('button', { name: 'Tambah subjek' }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Subjek' }), 'computer{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(screen.queryByRole('combobox', { name: 'Sains Komputer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tambah subjek' }));
    expect(screen.getByRole('combobox', { name: 'Subjek' })).toHaveValue('');
  });

  it('keeps the universal subjects, and says when the grades are only being tried', async () => {
    lab();
    expect(screen.queryByRole('button', { name: 'Buang Bahasa Melayu' })).not.toBeInTheDocument();
    expect(screen.getByText('Keputusan sebenar')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Bahasa Melayu' }), 'B');
    expect(screen.getByText('Cubaan')).toBeInTheDocument();
  });

  it('lists the science subjects ready to fill in, in an order that holds still', async () => {
    lab();
    const names = () => within(screen.getAllByRole('list')[1]!).getAllByRole('combobox').map((x) => (x as HTMLSelectElement).labels![0]!.textContent);
    expect(names()).toEqual(['Matematik Tambahan', 'Biologi', 'Fizik', 'Kimia']);
    const physics = screen.getByRole('combobox', { name: 'Fizik' });
    await userEvent.selectOptions(physics, 'A');
    expect(names()).toEqual(['Matematik Tambahan', 'Biologi', 'Fizik', 'Kimia']);
    expect(screen.getByRole('combobox', { name: 'Fizik' })).toBe(physics);
  });

  it('keeps the stream in step with the subjects until the student picks one', async () => {
    lab();
    const stream = screen.getByRole('combobox', { name: 'Aliran' });
    expect(stream).toHaveValue('stem_a');
    await userEvent.click(screen.getByRole('button', { name: 'Tambah subjek' }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Subjek' }), 'computer{Enter}');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Gred' }), 'A');
    await userEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(stream).toHaveValue('stem_c');
    await userEvent.selectOptions(stream, 'humanities');
    await userEvent.click(screen.getByRole('button', { name: 'Buang Sains Komputer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buang' }));
    expect(screen.queryByRole('combobox', { name: 'Sains Komputer' })).not.toBeInTheDocument();
    expect(stream).toHaveValue('humanities');
    await userEvent.selectOptions(stream, 'Pilih automatik');
    expect(stream).toHaveValue('stem_a');
  });
});
