import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InfoTip } from './info-tip';

describe('InfoTip', () => {
  const button = () => screen.getByRole('button');

  it('opens with one tap on a phone, and closes with a tap elsewhere', async () => {
    render(
      <>
        <InfoTip text="Nota" />
        <p>Lain</p>
      </>,
    );
    const user = userEvent.setup();
    await user.pointer({ keys: '[TouchA]', target: button() });
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    await user.pointer({ keys: '[TouchA]', target: screen.getByText('Lain') });
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens from the keyboard, and closes with Escape', async () => {
    render(<InfoTip text="Nota" />);
    await userEvent.tab();
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });
});
