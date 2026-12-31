import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '@/dictionaries/ms.json';
import { PickTypes } from './pick-types';

const { choose, replace } = vi.hoisted(() => ({ choose: vi.fn(), replace: vi.fn() }));
vi.mock('@/lib/interests/actions', () => ({ chooseInterests: choose }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const t = ms.interest.pick;
const card = (type: keyof typeof t.cards) => screen.getByRole('button', { name: t.cards[type] });
const save = () => screen.getByRole('button', { name: t.save });

beforeEach(() => {
  choose.mockReset();
  replace.mockReset();
});

it('takes up to three and saves them', async () => {
  choose.mockResolvedValue({ ok: true });
  render(<PickTypes locale="ms" t={t} chosen={[]} />);
  expect(save()).toBeDisabled();
  await userEvent.click(card('S'));
  await userEvent.click(card('A'));
  await userEvent.click(card('R'));
  expect(card('E')).toBeDisabled();
  await userEvent.click(card('A'));
  expect(card('E')).toBeEnabled();
  await userEvent.click(save());
  expect(choose).toHaveBeenCalledWith('ms', ['S', 'R']);
  expect(replace).toHaveBeenCalledWith('/ms/penilaian-minat');
});

it('says so when the choice cannot be saved, and keeps it on screen', async () => {
  choose.mockResolvedValue({ ok: false, error: 'generic' });
  render(<PickTypes locale="ms" t={t} chosen={['I']} />);
  await userEvent.click(save());
  expect(await screen.findByRole('alert')).toHaveTextContent(t.failed);
  expect(card('I')).toHaveAttribute('aria-pressed', 'true');
  expect(replace).not.toHaveBeenCalled();
});
