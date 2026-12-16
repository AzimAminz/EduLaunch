import { tidyOfficialText, type RequirementPart } from '@edulaunch/contracts';
import { checkLines, newLine, type EditorLine, type SavedRule } from './requirement-form';

/**
 * ePanduan requirement text (Syarat Am / Syarat Khas, kept as plain lines by the content service) read into blocks
 * a person can scan, and into editor lines with the rule each line most likely means. The lines are only a starting
 * point: the admin checks and corrects them, then publishes.
 */
export type TextBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'join'; text: 'DAN' | 'ATAU' }
  /** bullet: the line starts with "•" (a new condition); a plain line after ATAU continues that alternative. */
  | { kind: 'item'; text: string; subjects: string[]; section: string | null; bullet?: boolean };

const isHeading = (line: string) =>
  line.length <= 70 && !line.startsWith('•') && line === line.toUpperCase() && /[A-Z]/.test(line) && !/\d\)|\d\.\d/.test(line) && !line.endsWith('.');

export function parseRequirementText(text: string | null | undefined): TextBlock[] {
  return readBlocks(text).filter((b): b is TextBlock => b.kind !== 'notes');
}

/** The blocks, with where "Catatan:" (information after the conditions) starts. */
function readBlocks(text: string | null | undefined): Array<TextBlock | { kind: 'notes' }> {
  const blocks: Array<TextBlock | { kind: 'notes' }> = [];
  let section: string | null = null;
  for (const raw of (text ?? '').split('\n')) {
    if (!raw.trim()) continue;
    const last = blocks.at(-1);
    if (raw.startsWith('  - ')) {
      const subject = tidyOfficialText(raw.slice(4));
      if (last?.kind === 'item') last.subjects.push(subject);
      else blocks.push({ kind: 'item', text: subject, subjects: [], section });
      continue;
    }
    const line = raw.trim();
    if (line === 'DAN' || line === 'ATAU') {
      blocks.push({ kind: 'join', text: line });
      continue;
    }
    if (line === 'Catatan:') {
      // What follows is information about the programme, not conditions.
      blocks.push({ kind: 'notes' });
      continue;
    }
    if (isHeading(line)) {
      section = line;
      blocks.push({ kind: 'heading', text: line });
      continue;
    }
    blocks.push({ kind: 'item', text: tidyOfficialText(line.replace(/^•\s*/, '')), subjects: [], section, bullet: line.startsWith('•') });
  }
  return blocks;
}

/** A subject the editor can choose, with every name it may be written as. */
export interface MatchableSubject {
  id: string;
  qualification: string;
  keywords: string[];
}

type Item = Extract<TextBlock, { kind: 'item' }>;
/** A rule may also say which level it is for (its section), when the sentence names one and no heading does. */
type Rule = Pick<EditorLine, 'type' | 'subjectId' | 'subjectIds' | 'grade' | 'value' | 'count'> & { section?: string; join?: 'and' };

/** What one line means: rules (several = "ATAU", unless a rule says it joins with DAN), or why it stays text. */
export type Suggestion =
  | { kind: 'rules'; rules: Rule[] }
  /** declaration: a condition to confirm; note: context; subject: a named subject is unknown. */
  | { kind: 'text'; type: 'declaration' | 'note'; reason?: 'subject' };

const WORD_NUMBERS: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, lapan: 8, sembilan: 9 };
const GRADE = '([A-E][+-]?)';
/**
 * Conditions a student confirms or the university checks rather than results: interviews and tests (MEdSI, MSAT,
 * BMAT…), citizenship, descent and age, health, sports records, music certificates, and STAM results (no STAM
 * scale in EduLaunch yet).
 */
const DECLARATION =
  /temu duga|temuduga|ujian kelayakan|lulus ujian|warganegara|ketidakupayaan|buta warna|rabun|kesihatan|sihat|bebas daripada|tidak mempunyai|ujian fizikal|ujian bakat|perlu menduduki|MEdSI|tahap minimum ujian|MSAT|BMAT|GAMSAT|MCAT|berketurunan|berusia|bidang sukan|daya penglihatan|pendengaran|percakapan|\bJAYYID\b|\bSTAM\b|Yamaha|ABRSM|Royal Schools of Music|Trinity College|London College of Music|GUILD Music|bidang Muzik/i;
/** "Any N subjects not already counted" or "excluding …": checked by the student, since the system cannot tell which grades were counted. */
const NOT_COUNTED = /belum diambil kira|tidak termasuk mata\s?pelajaran/i;
/** The section a line is written for when the sentence names the level ("pada peringkat Matrikulasi / Asasi"). */
const SECTION_OF: Record<string, string> = { stpm: 'STPM', matriculation: 'MATRIKULASI / ASASI', foundation: 'MATRIKULASI / ASASI', spm: 'SPM' };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\((?:kertas julai|stpm|spm|matrikulasi|matriculation|asasi|foundation)\)/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const LEVEL: Record<string, string> = { spm: 'spm', stpm: 'stpm', asasi: 'foundation', matrikulasi: 'matriculation', diploma: 'diploma' };

/**
 * Which exams a line is about: said in the line ("di peringkat STPM"), else the section it sits under.
 * "Matrikulasi / Asasi" is either: a student brings one or the other.
 */
export function levelOf(text: string, section: string | null): string[] | null {
  const said =
    text.match(/peringkat\s+((?:SPM|STPM|Asasi|Matrikulasi|Diploma)(?:\s*\/\s*(?:SPM|STPM|Asasi|Matrikulasi|Diploma))*)/i)?.[1] ??
    section?.match(/\b((?:SPM|STPM|MATRIKULASI|ASASI)(?:\s*\/\s*(?:SPM|STPM|MATRIKULASI|ASASI))*)\b/)?.[1];
  if (!said) return null;
  return [...new Set(said.split('/').map((l) => LEVEL[l.trim().toLowerCase()]!).filter(Boolean))];
}

/**
 * The subject a name refers to ("BAHASA MELAYU / BAHASA MELAYU (KERTAS JULAI)" → Bahasa Melayu). With levels named,
 * only subjects at those levels; with none, SPM first ("Kimia" in an SPM-route line is SPM Kimia, not A-Level
 * Chemistry), then any.
 */
export function matchSubject(name: string, levels: string[] | null, subjects: MatchableSubject[]): MatchableSubject | null {
  return matchAtLevels(name, levels, subjects)[0] ?? null;
}

/** The subject a name refers to at each level named (Matrikulasi and Asasi Physics), or the best match. */
function matchAtLevels(name: string, levels: string[] | null, subjects: MatchableSubject[]): MatchableSubject[] {
  const names = name.split('/').map(norm).filter(Boolean);
  const find = (pool: MatchableSubject[]) => pool.find((s) => s.keywords.some((k) => names.includes(norm(k))));
  if (levels?.length) return levels.map((l) => find(subjects.filter((s) => s.qualification === l))).filter((s): s is MatchableSubject => !!s);
  const hit = find(subjects.filter((s) => s.qualification === 'spm')) ?? find(subjects);
  return hit ? [hit] : [];
}

/** Every subject a list item names ("Physics / Chemistry / Biology" → three), at each level named. */
export function matchSubjects(name: string, levels: string[] | null, subjects: MatchableSubject[]): MatchableSubject[] {
  const found = name.split('/').flatMap((n) => matchAtLevels(n, levels, subjects));
  return [...new Map(found.map((s) => [s.id, s])).values()];
}

const numberWord = (word: string, digits?: string) => (digits ? Number(digits) : (WORD_NUMBERS[word.toLowerCase()] ?? NaN));
const blank: Rule = { type: 'min_grade', subjectId: null, subjectIds: [], grade: null, value: '', count: '1' };

/**
 * The rule(s) one requirement line most likely means. Recognised: PNGK / CGPA, MUET band, "Gred C bagi matapelajaran
 * X" (names joined by "/" or "atau" are alternatives), "EMPAT (4) C dalam mana-mana matapelajaran" (credits), and
 * "Gred C dalam TIGA (3) mata pelajaran …" with a subject list (N from the list). Conditions (interview, citizenship,
 * health) become declarations; anything else stays as a note.
 */
export function suggestRules(
  block: Item,
  subjects: MatchableSubject[],
  validGrade: (subjectId: string, grade: string) => boolean,
  /** One line per needed item (reading ePanduan); false keeps one list line (a sentence typed in the editor). */
  split = true,
  /** Levels for a line that names none, from the line it is an alternative to (the line after ATAU). */
  inherited: string[] | null = null,
): Suggestion {
  const text = block.text;
  const level = levelOf(text, block.section) ?? inherited;

  const cgpa = text.match(/(?:PNGK|CGPA|Purata Nilai Gred Kumulatif)[^0-9]{0,30}(\d\.\d{1,2})/i);
  if (cgpa) return { kind: 'rules', rules: [{ ...blank, type: 'min_cgpa', value: cgpa[1]! }] };

  const muet = /MUET|Malaysian University English Test/i.test(text) ? text.match(/BAND\s*(\d(?:\.\d)?)/i) : null;
  if (muet) return { kind: 'rules', rules: [{ ...blank, type: 'min_muet', value: muet[1]! }] };

  if (NOT_COUNTED.test(text)) return { kind: 'text', type: 'declaration' };

  // "Gred B- dalam mana-mana DUA (2) mata pelajaran pada peringkat Matrikulasi / Asasi": credits at that level.
  const anyIn = text.match(new RegExp(`Gred\\s+${GRADE}\\s+dalam\\s+mana-mana\\s+([A-Za-z]+)\\s*\\((\\d+)\\)\\s+mata\\s?pelajaran`, 'i'));
  if (anyIn) {
    const section = !block.section && level ? SECTION_OF[level[0]!] : undefined;
    return { kind: 'rules', rules: [{ ...blank, type: 'min_credits', grade: anyIn[1]!.toUpperCase(), value: String(numberWord(anyIn[2]!, anyIn[3])), ...(section ? { section } : {}) }] };
  }

  const credits = text.match(new RegExp(`\\b([A-Za-z]+)\\s*\\((\\d+)\\)\\s*(?:Gred\\s+)?${GRADE}\\s+dalam\\s+mana-mana`, 'i'));
  if (credits) return { kind: 'rules', rules: [{ ...blank, type: 'min_credits', grade: credits[3]!.toUpperCase(), value: String(numberWord(credits[1]!, credits[2])) }] };

  const fromList = text.match(new RegExp(`Gred\\s+${GRADE}\\s+dalam\\s+([A-Za-z]+)\\s*\\((\\d+)\\)\\s+mata\\s?pelajaran`, 'i'));
  if (fromList && block.subjects.length) {
    const grade = fromList[1]!.toUpperCase();
    // Each listed item is one subject to choose; "A / B / C" in an item are alternatives for it.
    const items = block.subjects.map((n) => matchSubjects(n, level, subjects).map((s) => s.id)).filter((ids) => ids.length > 0);
    const ids = [...new Set(items.flat())];
    if (ids.length === 0) return { kind: 'text', type: 'note', reason: 'subject' };
    const needed = numberWord(fromList[2]!, fromList[3]);
    const gradeOf = (list: string[]) => (list.every((id) => validGrade(id, grade)) ? grade : null);
    // Every item needed ("DUA (2): Mathematics T; Physics / Chemistry"): one line per item, all met (DAN), so Physics
    // and Chemistry together do not stand in for Mathematics T, and ATAU blocks can share a line.
    if (split && items.length > 1 && needed >= items.length) {
      return {
        kind: 'rules',
        rules: items.map((list) =>
          list.length === 1
            ? { ...blank, subjectId: list[0]!, grade: gradeOf(list), join: 'and' as const }
            : { ...blank, type: 'subjects_from_list' as const, subjectIds: list, grade: gradeOf(list), count: '1', join: 'and' as const },
        ),
      };
    }
    const count = Math.min(needed, ids.length);
    return { kind: 'rules', rules: [{ ...blank, type: 'subjects_from_list', subjectIds: ids, grade: gradeOf(ids), count: String(count) }] };
  }

  const named = text.match(new RegExp(`Gred\\s+${GRADE}\\s+(?:bagi|dalam)\\s+(?:mata\\s?pelajaran|matapelajaran)\\s+(.+?)(?:\\s+mulai\\b|\\s+di peringkat\\b|\\.?$)`, 'i'));
  if (named) {
    const grade = named[1]!.toUpperCase();
    const found = named[2]!.split(/\s+atau\s+/i).map((n) => matchSubjects(n, level, subjects));
    if (found.some((s) => s.length === 0)) return { kind: 'text', type: 'note', reason: 'subject' };
    const unique = [...new Map(found.flat().map((s) => [s.id, s])).values()];
    return { kind: 'rules', rules: unique.map((s) => ({ ...blank, subjectId: s.id, grade: validGrade(s.id, grade) ? grade : null })) };
  }

  return { kind: 'text', type: DECLARATION.test(text) ? 'declaration' : 'note' };
}

/**
 * What one sentence typed or pasted by the admin means, as the line's kind and values: the same reading as filling
 * from ePanduan. A list written after a colon ("…: Mathematics T; Chemistry; Biology") is read as the subjects.
 * Alternatives in one sentence ("A atau B") give the first; the admin adds the other line.
 */
export function readSentence(text: string, section: string | null, subjects: MatchableSubject[], validGrade: (subjectId: string, grade: string) => boolean): Partial<EditorLine> {
  const [head, list] = text.includes(':') ? [text.slice(0, text.lastIndexOf(':') + 1), text.slice(text.lastIndexOf(':') + 1)] : [text, ''];
  const listed = list.split(/;|\n/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
  const block: Item = { kind: 'item', text: listed.length > 1 ? head.trim() : text.trim(), subjects: listed.length > 1 ? listed : [], section };
  const suggestion = suggestRules(block, subjects, validGrade, false);
  if (suggestion.kind === 'text') return { type: suggestion.type, join: 'and' };
  return suggestion.rules[0]!;
}


/** One condition as rules, any of which meets it (several = "ATAU" within the sentence). */
type Clause = Array<Partial<EditorLine>>;
/** Above this many conditions, "A ATAU B" blocks are left to the student to confirm instead. */
const MAX_CLAUSES = 16;

const ruleKey = (r: Partial<EditorLine>) =>
  JSON.stringify([r.type, r.subjectId ?? null, [...(r.subjectIds ?? [])].sort(), r.grade ?? null, r.value ?? '', r.count ?? '', r.section ?? '']);

/**
 * Alternatives that are each several conditions ("C in Mathematics and Physics ATAU C in Mathematics and Biology,
 * and C in SPM Fizik") as conditions that must all be met, each met by any of its rules: the same meaning, in the
 * form requirements are stored (AND of OR groups). Taking one condition from every alternative gives each new
 * condition; one that contains another is dropped, so the shared "C in Mathematics" stays a condition on its own.
 */
export function allOf(alternatives: Clause[][]): Clause[] | null {
  let product: Clause[] = [[]];
  for (const alternative of alternatives) {
    const next: Clause[] = [];
    for (const partial of product) for (const clause of alternative) next.push([...partial, ...clause]);
    if (next.length > MAX_CLAUSES * 4) return null;
    product = next;
  }
  const unique = product.map((clause) => [...new Map(clause.map((r) => [ruleKey(r), r])).values()]);
  const keys = unique.map((clause) => new Set(clause.map(ruleKey)));
  const kept = unique.filter((clause, i) =>
    !keys.some((other, j) => j !== i && other.size <= keys[i]!.size && [...other].every((k) => keys[i]!.has(k)) && (other.size < keys[i]!.size || j < i)),
  );
  return kept.length > MAX_CLAUSES ? null : kept;
}

const sentence = (item: Item) => (item.subjects.length ? `${item.text} ${item.subjects.join('; ')}` : item.text).slice(0, 1500);

/** One requirement line read: its conditions, or a line kept as text. */
type Unit =
  | { kind: 'rules'; clauses: Clause[]; base: { section: string; text: string }; bullet: boolean; general: boolean }
  | { kind: 'text'; type: 'declaration' | 'note'; base: { section: string; text: string } };
/** What the lines become: one line read, or an ATAU block of alternatives (each several conditions). */
type Entry = { kind: 'unit'; unit: Unit } | { kind: 'block'; alternatives: Clause[][]; texts: string[]; section: string; text?: boolean } | { kind: 'break' };

/**
 * One part (Syarat Am or Syarat Khas) of ePanduan text as editor lines: headings become each line's section, and
 * conditions joined by ATAU become one condition met by either. ePanduan writes "A and B ATAU C and D" as lines:
 * the alternative after ATAU runs over the plain lines that follow it, and the one before ATAU is as many lines
 * back (not past a heading, a CGPA or MUET line, or a line kept as text). Such blocks are rewritten with allOf, or
 * left to the student to confirm when they cannot be. Lines after "Catatan:" are information.
 */
export function linesFromText(text: string | null, part: RequirementPart, subjects: MatchableSubject[], validGrade: (subjectId: string, grade: string) => boolean): EditorLine[] {
  // 1. Each line read on its own.
  const tokens: Array<Unit | 'or' | 'break'> = [];
  let notes = false;
  let lastLevel: string[] | null = null;
  for (const block of readBlocks(text)) {
    if (block.kind === 'heading') tokens.push('break');
    else if (block.kind === 'join') tokens.push(block.text === 'ATAU' ? 'or' : 'break');
    else if (block.kind === 'notes') {
      notes = true;
      tokens.push('break');
    } else {
      const base = { section: block.section ?? '', text: sentence(block) };
      if (notes) {
        tokens.push({ kind: 'text', type: 'note', base });
        continue;
      }
      // A line right after ATAU that names no exam is at the exam of the line before it.
      const own = levelOf(block.text, block.section);
      const suggestion = suggestRules(block, subjects, validGrade, true, tokens.at(-1) === 'or' ? lastLevel : null);
      if (own && !/PNGK|CGPA|MUET/i.test(block.text)) lastLevel = own;
      if (suggestion.kind === 'text') {
        tokens.push({ kind: 'text', type: suggestion.type, base });
        continue;
      }
      // Rules joined by DAN are separate conditions; the rest of one sentence are alternatives of one condition.
      const clauses: Clause[] = [];
      for (const { join, ...rule } of suggestion.rules) {
        const line = { ...base, ...rule };
        if (clauses.length === 0 || join === 'and') clauses.push([line]);
        else clauses.at(-1)!.push(line);
      }
      const general = suggestion.rules.every((r) => r.type === 'min_muet' || r.type === 'min_cgpa');
      tokens.push({ kind: 'rules', clauses, base, bullet: !!block.bullet, general });
    }
  }

  // 2. ATAU blocks.
  const entries: Entry[] = [];
  const asText = (texts: string[], section: string): Entry => ({ kind: 'block', alternatives: [], texts, section, text: true });
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === 'break') {
      entries.push({ kind: 'break' });
      continue;
    }
    if (token !== 'or') {
      entries.push({ kind: 'unit', unit: token });
      continue;
    }
    // The alternative after ATAU: its first line, then plain lines that are not CGPA or MUET.
    const right: Unit[] = [];
    while (i + 1 < tokens.length) {
      const next = tokens[i + 1]!;
      if (next === 'or' || next === 'break') break;
      if (right.length > 0 && (next.kind === 'text' || next.bullet || next.general)) break;
      right.push(next);
      i += 1;
    }
    if (right.length === 0) continue;
    const last = entries.at(-1);
    const rightText = right.map((u) => u.base.text);
    if (last?.kind === 'block') {
      // A further alternative of the same block.
      if (last.text || right.some((u) => u.kind === 'text')) entries[entries.length - 1] = asText([...last.texts, ...rightText], last.section);
      else last.alternatives.push(right.flatMap((u) => (u.kind === 'rules' ? u.clauses : [])));
      continue;
    }
    // The alternative before ATAU: as many lines back as the one after it.
    const left: Unit[] = [];
    while (left.length < right.length) {
      const prev = entries.at(-1);
      if (prev?.kind !== 'unit' || (left.length > 0 && (prev.unit.kind === 'text' || (prev.unit.kind === 'rules' && prev.unit.general)))) break;
      if (prev.unit.kind === 'rules' && prev.unit.general) break;
      left.unshift(prev.unit);
      entries.pop();
    }
    if (left.length === 0) {
      entries.push(...right.map((unit): Entry => ({ kind: 'unit', unit })));
      continue;
    }
    const all = [...left, ...right];
    const section = all[0]!.base.section;
    const texts = [left.map((u) => u.base.text).join(' '), rightText.join(' ')];
    if (all.some((u) => u.kind === 'text')) entries.push(asText(texts, section));
    else entries.push({ kind: 'block', alternatives: [left, right].map((side) => side.flatMap((u) => (u.kind === 'rules' ? u.clauses : []))), texts, section });
  }

  // 3. Editor lines.
  const lines: EditorLine[] = [];
  const emitClause = (clause: Clause) => clause.forEach((rule, i) => lines.push(newLine(part, { ...rule, join: i === 0 ? 'and' : 'or' })));
  for (const entry of entries) {
    if (entry.kind === 'break') continue;
    if (entry.kind === 'unit') {
      if (entry.unit.kind === 'text') lines.push(newLine(part, { ...entry.unit.base, type: entry.unit.type, join: 'and' }));
      else entry.unit.clauses.forEach(emitClause);
      continue;
    }
    const clauses = entry.text ? null : allOf(entry.alternatives);
    if (clauses) clauses.forEach(emitClause);
    else lines.push(newLine(part, { section: entry.section, text: entry.texts.join(' ATAU ').slice(0, 1500), type: 'declaration', join: 'and' }));
  }
  return lines;
}

/** One tab of requirements: the categories that share exactly the same Syarat Am and Syarat Khas. */
export interface CategoryGroup {
  key: string;
  categories: Array<{ jenprog: string; category: string; route: string | null }>;
  general: string | null;
  special: { status: 'pending' | 'done' | 'failed'; text: string | null } | null;
  /** The route of a tab with no ePanduan categories (requirements written without ePanduan). */
  route?: string;
}

/** Categories with identical requirement text are shown once ("STPM Sains · STPM Sastera"), in the order found. */
export function groupCategories(
  categories: Array<{ jenprog: string; category: string; route: string | null; generalRequirements: string | null }>,
  special: Array<{ category: string; status: 'pending' | 'done' | 'failed'; text: string | null }>,
): CategoryGroup[] {
  const byCategory = new Map(special.map((s) => [s.category, s]));
  const groups = new Map<string, CategoryGroup>();
  for (const c of categories) {
    const s = byCategory.get(c.category);
    const key = JSON.stringify([c.generalRequirements, s?.status ?? null, s?.text ?? null]);
    const group = groups.get(key) ?? { key, categories: [], general: c.generalRequirements, special: s ? { status: s.status, text: s.text } : null };
    group.categories.push({ jenprog: c.jenprog, category: c.category, route: c.route });
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Both parts of one group's text (Syarat Am, and Syarat Khas once read) as editor lines. */
export function linesFromGroup(group: CategoryGroup, subjects: MatchableSubject[], validGrade: (subjectId: string, grade: string) => boolean): EditorLine[] {
  const special = group.special?.status === 'done' ? group.special.text : null;
  return [...linesFromText(group.general, 'general', subjects, validGrade), ...linesFromText(special, 'special', subjects, validGrade)];
}

/**
 * Rules to save as a draft straight from one group's ePanduan text. A line that cannot be checked as read (a subject
 * not known, a grade not on its scale) keeps its sentence as a note, for the admin to finish in the editor.
 */
export function rulesFromGroup(group: CategoryGroup, subjects: MatchableSubject[], validGrade: (subjectId: string, grade: string) => boolean): SavedRule[] {
  const lines = linesFromGroup(group, subjects, validGrade).filter((l) => l.text.trim().length >= 2);
  const bad = new Set(checkLines(lines).problems.map((p) => p.line));
  return checkLines(lines.map((l, i) => (bad.has(i) ? { ...l, type: 'note' as const, join: 'and' as const } : l))).rules;
}

/** The ePanduan list page a group's text comes from (its first category). */
export const groupSourceUrl = (group: CategoryGroup) =>
  `https://online.mohe.gov.my/epanduan/ProgramPengajian/kategoriCalon/${group.categories[0]!.category}?jenprog=${group.categories[0]!.jenprog}`;

