/** One cell; text a spreadsheet would run as a formula is kept as text. */
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** With the mark Excel needs to read Malay names and symbols as UTF-8. */
export const toCsv = (rows: ReadonlyArray<ReadonlyArray<string | number>>) => `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
