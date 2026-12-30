import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ms from '../../dictionaries/ms.json';
import { ComparePicker, CompareTick } from './compare-picker';

const t = ms.saved.compare;
const view = (saved: string[], shown = saved) => (
  <ComparePicker action="/ms/banding" savedIds={saved} t={t}>
    {shown.map((id) => (
      <CompareTick key={id} id={id} name={`Program ${id}`} t={t} />
    ))}
  </ComparePicker>
);
const tick = (id: string) => userEvent.click(screen.getByRole('checkbox', { name: `Banding Program ${id}` }));

describe('ComparePicker', () => {
  it('opens the comparison once two are ticked, and stops at three', async () => {
    render(view(['a', 'b', 'c', 'd']));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await tick('a');
    expect(screen.getByText('Tanda satu lagi')).toBeInTheDocument();
    await tick('b');
    expect(screen.getByRole('link', { name: 'Banding (2)' })).toHaveAttribute('href', '/ms/banding?p=a,b');
    await tick('c');
    expect(screen.getByRole('checkbox', { name: 'Banding Program d' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Kosongkan' }));
    expect(screen.getByRole('checkbox', { name: 'Banding Program a' })).not.toBeChecked();
  });

  it('offers no tick while only one programme is saved', () => {
    render(view(['a']));
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('keeps ticks from another page of the list and drops a programme that is no longer saved', async () => {
    const { rerender } = render(view(['a', 'b', 'c'], ['a', 'b']));
    await tick('a');
    await tick('b');
    rerender(view(['a', 'b', 'c'], ['c']));
    expect(screen.getByRole('link', { name: 'Banding (2)' })).toBeInTheDocument();
    rerender(view(['a', 'c'], ['a', 'c']));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Banding Program a' })).toBeChecked();
  });
});
