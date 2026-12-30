/** The average merit as typed in the programme form. */
export interface MeritInput {
  /** The figure to keep, or null when the field is empty. */
  merit: { intakeYear: number; value: number } | null;
  /** Problems by field name, as keys of the form's `errors`. */
  errors: { averageMerit?: 'meritInvalid'; meritYear?: 'meritYearRequired' };
}

/**
 * Reads the average merit and its year, the same way in the form and on the server. A merit is kept by year, so one
 * without a valid year is a problem to show, never something to drop quietly. Without a merit the year means nothing.
 * Next year is the latest: the newest year is the one shown, so a year far ahead would hide every later figure.
 */
export function readMerit(merit: string, year: string, thisYear = new Date().getFullYear()): MeritInput {
  const text = merit.trim();
  if (!text) return { merit: null, errors: {} };
  const value = /^\d+(\.\d*)?$/.test(text) ? Number(text) : NaN;
  const intakeYear = /^\d{4}$/.test(year.trim()) ? Number(year) : NaN;
  const errors: MeritInput['errors'] = {};
  if (!(value <= 100)) errors.averageMerit = 'meritInvalid';
  if (!(intakeYear >= 2000 && intakeYear <= thisYear + 1)) errors.meritYear = 'meritYearRequired';
  return Object.keys(errors).length ? { merit: null, errors } : { merit: { intakeYear, value }, errors };
}
