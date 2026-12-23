import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import en from '@/dictionaries/en.json';
import { LogoutButton } from './logout-button';

const signOut = vi.fn();
vi.mock('@/lib/auth/actions', () => ({ signOut: (...args: unknown[]) => signOut(...args) }));

describe('LogoutButton', () => {
  beforeEach(() => signOut.mockReset());

  it('opens the confirmation dialog and does not log out when cancelled', async () => {
    render(
      <LogoutButton locale="en" label={en.auth.signOut} copy={en.auth.logoutConfirm}>
        {en.auth.signOut}
      </LogoutButton>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Confirm Logout' });
    expect(dialog).toHaveTextContent('Are you sure you want to log out?');
    expect(signOut).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(signOut).not.toHaveBeenCalled();
  });

  it('logs out with locale when the user confirms', async () => {
    signOut.mockResolvedValue(undefined);
    render(
      <LogoutButton locale="en" label={en.auth.signOut} copy={en.auth.logoutConfirm}>
        {en.auth.signOut}
      </LogoutButton>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await userEvent.click(screen.getByRole('button', { name: 'Log Out' }));

    expect(signOut).toHaveBeenCalledTimes(1);
    const data = signOut.mock.calls[0]![0] as FormData;
    expect(data.get('locale')).toBe('en');
  });
});
