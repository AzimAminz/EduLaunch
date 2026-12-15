#!/usr/bin/env node
// Scores a user test results sheet (docs/user-test/keputusan-template.csv format):
//   node tools/scripts/user-test-score.mjs docs/user-test/keputusan.csv
// Prints task success rates and median times, each participant's SUS score, and the mean SUS.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Rows of a CSV file as objects keyed by header; handles quoted fields with commas, quotes and line breaks. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(field), (field = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim()));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/** System Usability Scale score (0–100) from ten answers 1–5; null when any answer is missing or out of range. */
export function susScore(answers) {
  if (answers.length !== 10 || answers.some((a) => !Number.isInteger(a) || a < 1 || a > 5)) return null;
  return answers.reduce((sum, a, i) => sum + (i % 2 === 0 ? a - 1 : 5 - a), 0) * 2.5;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');

function main(file) {
  const rows = parseCsv(readFileSync(file, 'utf8'));
  if (!rows.length) throw new Error('No participants in the sheet.');
  const tasks = Object.keys(rows[0]).filter((k) => /^T\d+_status$/.test(k)).map((k) => k.split('_')[0]);

  console.log(`${rows.length} participants\n\nTask  success  with help  failed  median time`);
  for (const t of tasks) {
    const statuses = rows.map((r) => r[`${t}_status`].toLowerCase()).filter(Boolean);
    const count = (s) => statuses.filter((x) => x === s).length;
    const unknown = statuses.filter((x) => !['berjaya', 'bantuan', 'gagal'].includes(x));
    if (unknown.length) console.warn(`  ${t}: unknown status ${[...new Set(unknown)].join(', ')} (use berjaya, bantuan or gagal)`);
    const times = rows.filter((r) => r[`${t}_status`].toLowerCase() !== 'gagal').map((r) => Number(r[`${t}_masa_s`])).filter((n) => Number.isFinite(n) && n > 0);
    const time = median(times);
    console.log(
      `${t.padEnd(5)} ${pct(count('berjaya'), statuses.length).padStart(7)}  ${pct(count('bantuan'), statuses.length).padStart(9)}  ${pct(count('gagal'), statuses.length).padStart(6)}  ${time === null ? '-' : `${time} s`}`,
    );
  }

  const scores = [];
  console.log('\nParticipant  SUS');
  for (const r of rows) {
    const score = susScore(Array.from({ length: 10 }, (_, i) => Number(r[`SUS${i + 1}`])));
    console.log(`${(r.peserta || '?').padEnd(12)} ${score ?? 'incomplete'}`);
    if (score !== null) scores.push(score);
  }
  if (scores.length) {
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const sd = scores.length > 1 ? Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / (scores.length - 1)) : 0;
    console.log(`\nMean SUS ${mean.toFixed(1)} (SD ${sd.toFixed(1)}, n = ${scores.length}); about 68 is the usual average, above 80 is good.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error('Usage: node tools/scripts/user-test-score.mjs <results.csv>');
    process.exit(1);
  }
  main(process.argv[2]);
}
