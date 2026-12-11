/**
 * Requirement reading golden sets: reads official ePanduan texts (fixtures) with the same reader admins use
 * ("Isi dari ePanduan", "Baca semula") and compares each condition with the hand-written expectation.
 * Development set: 30 texts, also used to find and fix reader bugs. Held-out set: 15 other texts, written before
 * the reader was run on them and never used to change it; its figure is the honest one.
 *
 *   pnpm --filter @edulaunch/web eval
 *
 * A condition is correct when the reader produced exactly the same rules for it (subjects, grade, count, value).
 * Recall: expected conditions read correctly. Precision: conditions read that are correct. No database needed.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { rulesFromGroup, type MatchableSubject } from '../lib/admin/epanduan-text';
import { gradesFor, type SavedRule } from '../lib/admin/requirement-form';

type Condition = string | { anyOf: Array<Array<string>> };
interface Golden {
  macros?: Record<string, string[] | string>;
  cases: Array<{ code: string; category: string; expect: Array<Condition> }>;
}
type Text = { code: string; category: string; name: string; general: string | null; special: string | null };

const here = import.meta.dirname;
const read = <T>(file: string) => JSON.parse(readFileSync(join(here, file), 'utf8')) as T;
const golden = read<Golden>('requirement-reading-golden.json');
const macros = golden.macros!;
const SETS = [
  { name: 'development', golden, texts: read<{ texts: Text[] }>('fixtures/requirement-texts.json').texts, size: 30 },
  { name: 'held-out', golden: read<Golden>('requirement-reading-holdout.json'), texts: read<{ texts: Text[] }>('fixtures/requirement-texts-holdout.json').texts, size: 15 },
];
const { subjects: list } = read<{ subjects: Array<{ qualification: string; name: string; keywords: string[] }> }>('fixtures/subjects.json');

const PREFIX: Record<string, string> = { t: 'stpm', m: 'matriculation', f: 'foundation' };
const subjects: MatchableSubject[] = list.map((s) => ({ id: `${s.qualification}:${s.name}`, qualification: s.qualification, keywords: s.keywords }));
const known = new Set(subjects.map((s) => s.id));
const qualificationOf = new Map(subjects.map((s) => [s.id, s.qualification]));
const validGrade = (id: string, grade: string) => gradesFor(qualificationOf.get(id)).includes(grade);

/** "t:Kimia (STPM)" → "stpm:Kimia (STPM)"; no prefix is SPM. */
function subject(name: string): string {
  const m = /^([tmf]):(.+)$/.exec(name.trim());
  const id = m ? `${PREFIX[m[1]!]}:${m[2]}` : `spm:${name.trim()}`;
  if (!known.has(id)) throw new Error(`Golden names an unknown subject: ${name}`);
  return id;
}

const num = (v: number | string | null, digits: number) => Number(v).toFixed(digits);
const gradeRule = (id: string, grade: string) => `grade ${id} ${grade}`;
const listRule = (grade: string, count: number, ids: string[]) => (ids.length === 1 && count === 1 ? gradeRule(ids[0]!, grade) : `list ${grade} ${count} [${[...new Set(ids)].sort().join(', ')}]`);

/** One expected rule in canonical form. */
function expectedRule(text: string): string {
  const t = text.trim();
  let m: RegExpExecArray | null;
  if (t === 'confirm') return 'confirm';
  if ((m = /^grade (.+) (\S+)$/.exec(t))) return gradeRule(subject(m[1]!), m[2]!);
  if ((m = /^list (\S+) (\d+) \[(.*)\]$/.exec(t))) {
    const names = m[3]!.replace('@ISLAM', String(macros['@ISLAM'])).split(',');
    return listRule(m[1]!, Number(m[2]), names.map(subject));
  }
  if ((m = /^credits (\S+) (\d+)(?: @(\w+))?$/.exec(t))) return `credits ${m[1]} ${m[2]}${m[3] ? ` @${m[3]}` : ''}`;
  if ((m = /^cgpa (\S+)$/.exec(t))) return `cgpa ${num(m[1]!, 2)}`;
  if ((m = /^muet (\S+)$/.exec(t))) return `muet ${num(m[1]!, 1)}`;
  throw new Error(`Golden rule not understood: ${t}`);
}

/** One produced rule in the same canonical form; null for notes (information, not conditions). */
function producedRule(r: SavedRule): string | null {
  switch (r.conditionType) {
    case 'note':
      return null;
    case 'declaration':
      return 'confirm';
    case 'min_grade':
      return gradeRule(r.subjectId ?? '?', r.minGrade ?? '?');
    case 'subjects_from_list':
      return listRule(r.minGrade ?? '?', r.minCount ?? 1, r.subjectIds);
    case 'min_credits': {
      const level = r.section && /\bSTPM\b/i.test(r.section) ? ' @stpm' : r.section && /MATRIK|ASASI/i.test(r.section) ? ' @matriculation' : '';
      return `credits ${r.minGrade ?? 'C'} ${num(r.minValue, 0)}${level}`;
    }
    case 'min_cgpa':
      return `cgpa ${num(r.minValue, 2)}`;
    case 'min_muet':
      return `muet ${num(r.minValue, 1)}`;
    default:
      return `${r.conditionType} [${r.necCodes.join(', ')}]`;
  }
}

/** A condition met by any of its rules; "1 of [A, B] at G" is written as "A at G | B at G" (the same meaning). */
const condition = (rules: string[]) =>
  [...new Set(rules.flatMap((r) => {
    const one = /^list (\S+) 1 \[(.*)\]$/.exec(r);
    return one ? one[2]!.split(', ').map((id) => gradeRule(id, one[1]!)) : [r];
  }))].sort().join(' | ');

/** (A and B) or (C and D) as conditions that must all be met: one from each alternative, minus any containing another. */
function conditionsOf(alternatives: string[][][]): string[] {
  let product: string[][] = [[]];
  for (const alternative of alternatives) product = product.flatMap((p) => alternative.map((c) => [...p, ...c]));
  const sets = product.map((p) => new Set(p));
  const kept = sets.filter((s, i) => !sets.some((o, j) => j !== i && o.size <= s.size && [...o].every((x) => s.has(x)) && (o.size < s.size || j < i)));
  return kept.map((s) => condition([...s]));
}

function expected(items: Condition[]): string[] {
  return items.flatMap((item) => {
    if (typeof item !== 'string') return conditionsOf(item.anyOf.map((alt) => alt.map((c) => c.split(' | ').map(expectedRule))));
    const macro = macros[item];
    if (Array.isArray(macro)) return expected(macro);
    return [condition(item.split(' | ').map(expectedRule))];
  });
}

function produced(text: Text): string[] {
  const rules = rulesFromGroup({ key: '', categories: [], general: text.general, special: text.special ? { status: 'done', text: text.special } : null }, subjects, validGrade);
  const groups = new Map<string, string[]>();
  for (const r of rules) {
    const rule = producedRule(r);
    if (rule === null) continue;
    const key = `${r.part}:${r.orGroup}`;
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  // A group with a line to confirm is confirmed by the student as a whole.
  return [...groups.values()].map((g) => (g.includes('confirm') ? 'confirm' : condition(g)));
}

/** Matched, missing (expected, not read) and extra (read, not expected), as multisets. */
function compare(want: string[], got: string[]) {
  const left = [...got];
  const missing: string[] = [];
  let matched = 0;
  for (const w of want) {
    const i = left.indexOf(w);
    if (i >= 0) {
      left.splice(i, 1);
      matched += 1;
    } else missing.push(w);
  }
  return { matched, missing, extra: left };
}

const pct = (a: number, b: number) => Math.round((a / b) * 1000) / 10;

function score(set: (typeof SETS)[number]) {
  const results = set.golden.cases.map((c) => {
    const text = set.texts.find((t) => t.code === c.code && t.category === c.category);
    if (!text) throw new Error(`No fixture text for ${c.code} ${c.category}`);
    const want = expected(c.expect);
    const got = produced(text);
    return { code: c.code, category: c.category, name: text.name, expected: want.length, read: got.length, ...compare(want, got) };
  });
  const expectedTotal = results.reduce((a, r) => a + r.expected, 0);
  const readTotal = results.reduce((a, r) => a + r.read, 0);
  const matched = results.reduce((a, r) => a + r.matched, 0);
  const exact = results.filter((r) => r.missing.length === 0 && r.extra.length === 0).length;
  const summary = { set: set.name, texts: results.length, exactTexts: exact, conditions: expectedTotal, recall: pct(matched, expectedTotal), precision: pct(matched, readTotal) };

  console.log(`\nRequirement reading (${set.name}) — ${results.length} texts: ${exact} read exactly (${pct(exact, results.length)}%)`);
  console.log(`  conditions: ${matched}/${expectedTotal} read correctly (recall ${summary.recall}%), ${matched}/${readTotal} of those read are correct (precision ${summary.precision}%)`);
  for (const r of results.filter((x) => x.missing.length || x.extra.length)) {
    console.log(`  ✗ ${r.code} ${r.category} ${r.name}`);
    for (const m of r.missing) console.log(`      missing: ${m}`);
    for (const e of r.extra) console.log(`      extra:   ${e}`);
  }
  return { ...summary, results };
}

test('requirement reading golden sets', () => {
  const sets = SETS.map((set) => {
    const scored = score(set);
    expect(scored.texts).toBe(set.size);
    return scored;
  });
  mkdirSync(join(here, 'results'), { recursive: true });
  writeFileSync(join(here, 'results', 'requirement-reading.json'), `${JSON.stringify({ ranAt: new Date().toISOString(), sets }, null, 2)}\n`);
});
