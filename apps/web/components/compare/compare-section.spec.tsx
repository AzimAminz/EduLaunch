import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import en from '../../dictionaries/en.json';
import { CompareSection } from './compare-section';

const options = [
  { id: 'p1', name: 'Certificate in IT', institution: 'Kolej Komuniti A' },
  { id: 'p2', name: 'Bachelor of CS', institution: 'Universiti B' },
  { id: 'p3', name: 'Foundation in Science', institution: 'Universiti B' },
  { id: 'p4', name: 'Diploma Multimedia', institution: 'Politeknik C' },
];

describe('CompareSection', () => {
  it('starts collapsed with the comparison summary and toggle button', () => {
    render(
      <CompareSection action="/en/banding" options={options} selectedIds={['p1', 'p2', 'p3']} maxCompared={3} t={en.compare}>
        <div>Table content</div>
      </CompareSection>,
    );
    expect(screen.getByText('Comparing 3 of 4 saved programmes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change programmes' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Change comparison selection')).not.toBeInTheDocument();
    expect(screen.getByText('Table content')).toBeInTheDocument();
  });

  it('expands above the table, enforces the max counter, and resets on Cancel', async () => {
    render(
      <CompareSection action="/en/banding" options={options} selectedIds={['p1', 'p2', 'p3']} maxCompared={3} t={en.compare}>
        <div>Table content</div>
      </CompareSection>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Change programmes' }));
    expect(screen.getByRole('button', { name: 'Hide selection' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Diploma Multimedia/ })).toBeDisabled();

    // Uncheck one, pick another, then Cancel to discard changes.
    await userEvent.click(screen.getByRole('checkbox', { name: /Certificate in IT/ }));
    expect(screen.getByText('2 of 3 selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /Diploma Multimedia/ }));
    expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Change comparison selection')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Change programmes' }));
    expect(screen.getByRole('checkbox', { name: /Certificate in IT/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Diploma Multimedia/ })).not.toBeChecked();
  });
});
