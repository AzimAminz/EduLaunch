import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import en from '@/dictionaries/en.json';

const saveProfile = vi.fn();
const saveNotifications = vi.fn();
const signOutOtherDevices = vi.fn();
const deleteAccount = vi.fn();
vi.mock('@/lib/settings/actions', () => ({
  saveProfile: (...args: unknown[]) => saveProfile(...args),
  changeEmail: vi.fn(),
  changePassword: vi.fn(),
  saveNotifications: (...args: unknown[]) => saveNotifications(...args),
  signOutOtherDevices: (...args: unknown[]) => signOutOtherDevices(...args),
  confirmParentConsent: vi.fn(),
  deleteAccount: (...args: unknown[]) => deleteAccount(...args),
}));

const { ProfileForm, EmailForm, PasswordForm, NotificationsForm, SignOutOthers, DeleteAccountForm } = await import('./forms');

describe('Settings view-first forms', () => {
  beforeEach(() => {
    saveProfile.mockReset();
    saveNotifications.mockReset();
  });

  it('shows read-only values by default and opens Edit Mode only on click', async () => {
    render(<ProfileForm locale="en" values={{ fullName: 'Aina', schoolName: 'SMK Melaka', state: '', dateOfBirth: '2008-05-12' }} t={en.settings} errors={en.auth.errors} />);
    expect(screen.getByText('Aina')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Full name/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Aina');
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('asks for confirmation when cancelling with unsaved changes', async () => {
    render(<ProfileForm locale="en" values={{ fullName: 'Aina', schoolName: '', state: '', dateOfBirth: '' }} t={en.settings} errors={en.auth.errors} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Full name/ }), ' Rahman');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.queryByRole('textbox', { name: /Full name/ })).not.toBeInTheDocument();
    expect(screen.getByText('Aina')).toBeInTheDocument();
  });

  it('saves profile and returns to View Mode with updated info', async () => {
    saveProfile.mockResolvedValue({ savedAt: Date.now() });
    render(<ProfileForm locale="en" values={{ fullName: 'Aina', schoolName: '', state: '', dateOfBirth: '' }} t={en.settings} errors={en.auth.errors} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    const input = screen.getByRole('textbox', { name: /Full name/ });
    await userEvent.clear(input);
    await userEvent.type(input, 'Aina Rahman');
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText('Aina Rahman')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Full name/ })).not.toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });

  it('uses descriptive action labels for email and password, and direct toggle switches for notifications', async () => {
    saveNotifications.mockResolvedValue({ savedAt: Date.now() });
    render(
      <>
        <EmailForm locale="en" email="aina@example.com" t={en.settings} errors={en.auth.errors} />
        <PasswordForm locale="en" t={en.settings} errors={en.auth.errors} />
        <NotificationsForm locale="en" prefs={{ requirementChanges: true, resultReleases: false }} t={en.settings} errors={en.auth.errors} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Change Email' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change Password' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Preferences' })).not.toBeInTheDocument();
    expect(screen.getByText('aina@example.com')).toBeInTheDocument();

    const switches = screen.getAllByRole('switch');
    expect(switches[0]).toBeChecked();
    expect(switches[1]).not.toBeChecked();

    await userEvent.click(switches[1]!);
    expect(saveNotifications).toHaveBeenCalledTimes(1);
    expect(switches[1]).toBeChecked();
  });

  it('asks for confirmation before signing out other devices', async () => {
    signOutOtherDevices.mockReset();
    signOutOtherDevices.mockResolvedValue({ notice: 'signedOutOthers', savedAt: Date.now() });
    render(<SignOutOthers t={en.settings} errors={en.auth.errors} />);

    await userEvent.click(screen.getByRole('button', { name: 'Sign out of other devices' }));
    expect(screen.getByRole('alertdialog', { name: 'Sign out of other devices?' })).toBeInTheDocument();
    expect(signOutOtherDevices).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(signOutOtherDevices).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out of other devices' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOutOtherDevices).toHaveBeenCalledTimes(1);
  });

  it('shows only the Delete account button first, then confirms and asks for password in two popups', async () => {
    deleteAccount.mockReset();
    deleteAccount.mockResolvedValue({ error: 'invalid' });
    render(<DeleteAccountForm locale="en" t={en.settings} errors={en.auth.errors} />);

    expect(screen.queryByLabelText(/Current password/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en.settings.privacy.deleteButton }));

    expect(screen.getByRole('alertdialog', { name: en.settings.privacy.deleteConfirmTitle })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en.settings.privacy.deleteConfirmYes }));

    expect(screen.getByRole('alertdialog', { name: en.settings.privacy.deletePasswordTitle })).toBeInTheDocument();
    expect(screen.getByLabelText(/Current password/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: en.settings.privacy.deleteCancel }));
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/Current password/)).not.toBeInTheDocument();
  });
});
