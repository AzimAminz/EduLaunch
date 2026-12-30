import { tidyOfficialText } from '@edulaunch/contracts';
import { ARTS, HEADS, KEPT_SUBJECTS, LANGUAGES, LEVELS, MODIFIERS, PHRASES, SECTIONS, SENTENCES, SUBJECTS } from './glossary.js';

/** Returns null whenever any part is not in the glossary: the rules never guess. */
type Translated = string | null;

const own = (map: Record<string, string>, key: string): Translated => (Object.hasOwn(map, key) ? map[key]! : null);
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

// --- Programme names ---------------------------------------------------------------------------------------------

/** A field of study: a known phrase, or "head modifier" turned round. */
function phrase(text: string): Translated {
  const key = tidy(text).toLowerCase();
  const known = own(PHRASES, key);
  if (known) return known;
  const language = /^bahasa dan linguistik (.+)$/.exec(key);
  if (language) {
    const name = own(LANGUAGES, language[1]!);
    return name && `${name} Language and Linguistics`;
  }
  for (const [head, english] of HEADS) {
    if (!key.startsWith(`${head} `)) continue;
    const modifier = own(MODIFIERS, key.slice(head.length + 1));
    if (modifier) return `${modifier} ${english}`;
  }
  return null;
}

/** What follows "Bachelor of": Science and Arts degrees in a subject read "Science in Physics", "Arts in History". */
function degreeSubject(text: string): Translated {
  const key = tidy(text).toLowerCase();
  if (key === 'undang-undang') return 'Laws';
  // "Sains Kimia" is a science degree in Chemistry, not "Chemical Science".
  const science = key.startsWith('sains ') ? own(PHRASES, key.slice(6)) : null;
  if (science) return `Science in ${science}`;
  const direct = phrase(key);
  if (direct) return direct;
  if (key.startsWith('sains ')) {
    const subject = phrase(key.slice(6));
    return subject && `Science in ${subject}`;
  }
  if (key.startsWith('sastera ')) {
    const subject = own(ARTS, key.slice(8)) ?? phrase(key.slice(8));
    return subject && `Arts in ${subject}`;
  }
  return null;
}

/** "(Fizik)" is translated; "(MJIIT, UTM KL)" and "(IoT)" are names and stay. */
function bracket(text: string): Translated {
  return phrase(text) ?? (/^[A-Z][A-Za-z]*[A-Z](, ?[A-Z]+( [A-Z]+)*)*$/.test(text) ? text : null);
}

const QUALIFICATIONS: Array<[RegExp, (subject: string) => Translated]> = [
  [/^(?:ijazah )?sarjana muda (.+)$/i, (s) => prefixed('Bachelor of ', degreeSubject(s))],
  [/^bacelor (.+)$/i, (s) => prefixed('Bachelor of ', degreeSubject(s))],
  [/^diploma (.+)$/i, (s) => prefixed('Diploma in ', phrase(s))],
  [/^asasi (.+)$/i, (s) => prefixed('Foundation in ', foundation(s))],
  [/^sijil (.+)$/i, (s) => prefixed('Certificate in ', phrase(s))],
  [/^aliran (.+)$/i, (s) => { const p = phrase(s); return p && `${p} Stream`; }],
];
const prefixed = (prefix: string, rest: Translated) => rest && prefix + rest;
/** "Pengajian Islam dan Sains": two fields joined by "dan". */
function foundation(text: string): Translated {
  const parts = tidy(text).split(/ dan /i).map(phrase);
  return phrase(text) ?? (parts.every(Boolean) ? parts.join(' and ') : null);
}

export function translateProgrammeName(name: string): Translated {
  const text = tidy(name);
  if (/^sarjana muda perubatan dan sarjana muda pembedahan$/i.test(text)) return 'Bachelor of Medicine and Bachelor of Surgery';
  // The name is a qualification with its subject, then "dengan …" and "(…)" parts in any order.
  const [head, ...rest] = text.split(/\s*(\([^)]*\)|\bdengan [^()]+?(?= dengan |\s*\(|$))\s*/i).map(tidy).filter(Boolean);
  if (!head) return null;
  const rule = QUALIFICATIONS.find(([pattern]) => pattern.test(head));
  if (!rule) return null;
  const out: Translated[] = [rule[1](rule[0].exec(head)![1]!)];
  for (const part of rest) {
    if (part.startsWith('(')) {
      const inner = bracket(part.slice(1, -1).trim());
      out.push(inner && `(${inner})`);
    } else {
      const added = part.replace(/^dengan /i, '');
      const english = added.toLowerCase() === 'kepujian' ? 'Honours' : phrase(added);
      out.push(english && `with ${english}`);
    }
  }
  return out.every(Boolean) ? out.join(' ') : null;
}

// --- Requirement sentences -----------------------------------------------------------------------------------------

const NUMBERS: Record<string, string> = { SATU: 'ONE', DUA: 'TWO', TIGA: 'THREE', EMPAT: 'FOUR', LIMA: 'FIVE', ENAM: 'SIX', TUJUH: 'SEVEN', LAPAN: 'EIGHT' };
const GRADE = '([A-G][+-]?)';
const COUNT = `(${Object.keys(NUMBERS).join('|')}) \\((\\d)\\)`;
const AT = '(?: (?:di|pada) peringkat ([^:;.]+?))';

const level = (text: string | undefined): Translated => (text === undefined ? '' : prefixed(' at ', (() => { const l = own(LEVELS, text.toLowerCase()); return l && `${l} level`; })()));
const count = (word: string, digit: string) => `${NUMBERS[word]} (${digit})`;
const subjectsWord = (digit: string) => (digit === '1' ? 'subject' : 'subjects');

export type SubjectNames = ReadonlyMap<string, string>;

function subject(name: string, names: SubjectNames): Translated {
  const key = tidy(name).toLowerCase();
  return own(SUBJECTS, key) ?? (KEPT_SUBJECTS.has(key) ? tidy(name) : (names.get(key) ?? null));
}

/** "A / B; C" with its separators kept: they carry the meaning (either / and). */
function subjectList(text: string, names: SubjectNames): Translated {
  const parts = tidy(text).split(/(\s*[;/]\s*)/);
  const out = parts.map((p, i) => (i % 2 ? (p.includes(';') ? '; ' : ' / ') : subject(p, names)));
  return out.every(Boolean) ? out.join('') : null;
}

type Pattern = [RegExp, (m: RegExpExecArray, names: SubjectNames) => Translated];
/** Joins the parts of a sentence; null when one of them could not be translated. */
const say = (...parts: Translated[]): Translated => (parts.some((p) => p === null) ? null : parts.join(''));

const PATTERNS: Pattern[] = [
  [new RegExp(`^Mendapat sekurang-kurangnya PNGK (\\d\\.\\d\\d)${AT}$`), (m) => say(`Obtain a CGPA of at least ${m[1]}`, level(m[2]))],
  [/^Purata Nilai Gred Kumulatif \(PNGK\) (\d\.\d\d)$/, (m) => `A Cumulative Grade Point Average (CGPA) of ${m[1]}`],
  [
    /^Mendapat sekurang-kurangnya BAND (\d\.\d)(?: dalam Malaysian University English Test \(MUET\)){1,2} untuk (?:keputusan yang diperolehi mulai|peperiksaan yang bermula) sesi (\d) tahun (\d{4}) mengikut tempoh sah lakunya ialah (\d) tahun mulai tarikh keputusan ujian dikeluarkan$/i,
    (m) => `Obtain at least BAND ${m[1]} in the Malaysian University English Test (MUET), for tests from Session ${m[2]} of ${m[3]} onwards, within the validity period of ${m[4]} years from the date the results were released`,
  ],
  [new RegExp(`^Gred ${GRADE} bagi matapelajaran ([^.]+?)(?: mulai tahun (\\d{4}))?$`), (m, n) => say(`Grade ${m[1]} in `, subjectList(m[2]!, n), m[3] ? ` from ${m[3]} onwards` : '')],
  [new RegExp(`^${COUNT} (?:Gred )?${GRADE} dalam mana-mana matapelajaran yang belum dikira$`), (m) => `Grade ${m[3]} in any ${count(m[1]!, m[2]!)} ${subjectsWord(m[2]!)} not yet counted`],
  [
    new RegExp(`^Mendapat sekurang-kurangnya Gred ${GRADE} dalam (mana-mana )?${COUNT} mata pelajaran( yang belum diambil kira)?${AT}?(?: tidak termasuk mata pelajaran berikut: (.+))?$`),
    (m, n) =>
      say(`Obtain at least Grade ${m[1]} in ${m[2] ? 'any ' : ''}${count(m[3]!, m[4]!)} ${subjectsWord(m[4]!)}${m[5] ? ' not yet counted' : ''}`, level(m[6]), m[7] ? prefixed(', not including: ', subjectList(m[7], n)) : ''),
  ],
  [
    new RegExp(`^Mendapat sekurang-kurangnya Gred ${GRADE} dalam ${COUNT} mata pelajaran(?: berikut)?${AT}?(?: berikut)?: (.+)$`),
    (m, n) => say(`Obtain at least Grade ${m[1]} in ${count(m[2]!, m[3]!)} of these subjects`, level(m[4]), prefixed(': ', subjectList(m[5]!, n))),
  ],
  [
    // ePanduan's wording for two grades over one list ("Gred A dalam DUA (2) … DAN A- dalam SATU (1) …").
    new RegExp(`^Mendapat sekurang-kurangnya Gred ${GRADE} dalam ${COUNT} mata pelajaran di peringkat DAN ${GRADE} dalam ${COUNT} mata pelajaran${AT}: (.+)$`),
    (m, n) =>
      say(
        `Obtain at least Grade ${m[1]} in ${count(m[2]!, m[3]!)} ${subjectsWord(m[3]!)} AND ${m[4]} in ${count(m[5]!, m[6]!)} ${subjectsWord(m[6]!)}`,
        level(m[7]),
        prefixed(', from: ', subjectList(m[8]!, n)),
      ),
  ],
  [new RegExp(`^Mendapat sekurang-kurangnya Gred ${GRADE} dalam mata pelajaran ([^:;.]+?)${AT}?$`), (m, n) => say(`Obtain at least Grade ${m[1]} in `, subjectList(m[2]!, n), level(m[3]))],
  [/^Minimum Sijil Gred (\d) (.+)$/, (m) => `At least a Grade ${m[1]} certificate from ${m[2]}`],
  [/^Sijil (.+) sekurang-kurangnya Gred (\d)(;?)$/, (m) => `${m[1]} certificate, at least Grade ${m[2]}${m[3]}`],
  [
    /^Calon yang berjaya untuk mengikuti program (Sarjana Muda .+? \(.+?\)) \((\w+)\) dengan Kepujian akan mengikuti SALAH SATU minor yang akan ditetapkan oleh universiti seperti Amalan Bengkel Mesin \/ Pemesinan Industri \/ Kimpalan \/ Automotif \/ Penyejukan dan Penyaman Udara$/,
    (m) =>
      say('Candidates accepted into the ', translateProgrammeName(`${m[1]} dengan Kepujian`), ` programme (${m[2]}) will take ONE minor set by the university, such as Machine Workshop Practice / Industrial Machining / Welding / Automotive / Refrigeration and Air Conditioning`),
  ],
  [
    new RegExp(`^Mendapat sekurang-kurangnya (JAYYID(?: JIDDAN)?)(?: dalam mana-mana ${COUNT} mata pelajaran)? pada peringkat STAM$`),
    (m) => `Obtain at least ${m[1]}${m[2] ? ` in any ${count(m[2], m[3]!)} ${subjectsWord(m[3]!)}` : ''} at STAM level`,
  ],
  [
    new RegExp(`^Mendapat sekurang-kurangnya Gred ${GRADE} dalam mana-mana ${COUNT} mata pelajaran selain di ?atas${AT}$`),
    (m) => say(`Obtain at least Grade ${m[1]} in any ${count(m[2]!, m[3]!)} ${subjectsWord(m[3]!)} other than the above`, level(m[4])),
  ],
  [new RegExp(`^Gred ${GRADE} dalam mata pelajaran ([^:;.]+?)${AT}$`), (m, n) => say(`Grade ${m[1]} in `, subjectList(m[2]!, n), level(m[3]))],
  [/^Sijil (.+) Gred (\d)$/, (m) => `${m[1]} certificate, Grade ${m[2]}`],
  [/^(Gred) (\d) (Associated Board .+)$/, (m) => `Grade ${m[2]} from the ${m[3]}`],
  // Sample data
  [new RegExp(`^Sekurang-kurangnya ${GRADE} dalam (.+)$`), (m, n) => say(`At least ${m[1]} in `, subject(m[2]!, n))],
  [new RegExp(`^Pelajar digalakkan memperoleh sekurang-kurangnya ${GRADE} dalam (.+)$`), (m, n) => say(`Students are encouraged to obtain at least ${m[1]} in `, subject(m[2]!, n))],
  [/^Lulus (Bahasa Melayu|Sejarah)$/, (m, n) => say('Pass in ', subject(m[1]!, n))],
];

const SAMPLE = '[Contoh] ';
/** The glossary's sentences, laid out as they are stored. */
const KNOWN_SENTENCES = Object.fromEntries(Object.entries(SENTENCES).map(([ms, en]) => [tidyOfficialText(ms).toLowerCase(), en]));

/** One official requirement sentence or section heading; null when the rules cannot read all of it. */
export function translateRequirement(text: string, names: SubjectNames = new Map()): Translated {
  if (text.startsWith(SAMPLE)) return prefixed(SAMPLE, translateRequirement(text.slice(SAMPLE.length), names));
  const full = tidy(text);
  const heading = own(SECTIONS, full.toLowerCase());
  if (heading) return heading;
  const stop = full.endsWith('.') ? '.' : '';
  const body = stop ? full.slice(0, -1) : full;
  const fixed = own(KNOWN_SENTENCES, body.toLowerCase());
  if (fixed) return fixed + stop;
  for (const [pattern, write] of PATTERNS) {
    const m = pattern.exec(body);
    const out = m && write(m, names);
    if (out) return out + stop;
  }
  // Several sentences run together (a note).
  const sentences = full.split(/(?<=[a-z]{2}\.) (?=[A-Z])/);
  if (sentences.length > 1) {
    const parts = sentences.map((x) => translateRequirement(x, names));
    if (parts.every(Boolean)) return parts.join(' ');
  }
  // Two official sentences stored as one line of alternatives.
  const either = full.split(' ATAU ');
  if (either.length > 1) {
    const parts = either.map((x) => translateRequirement(x, names));
    if (parts.every(Boolean)) return parts.join(' OR ');
  }
  return null;
}

/** A text of several lines (a note with its bullets), when the rules can read every one of them. */
export function everyLine(text: string, read: (line: string) => Translated): Translated {
  const lines = text.split('\n').map((line) => {
    const [, mark = '', words = ''] = /^([•-] )?(.*)$/.exec(line.trim())!;
    const out = words && read(words);
    return out === null ? null : mark + out;
  });
  return lines.every((x) => x !== null) ? lines.join('\n') : null;
}

// --- Checks on what the model wrote --------------------------------------------------------------------------------

const sorted = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).map((x) => x.replace(/^(gred|grade)\s+/i, '')).sort().join('|');

/**
 * Whether a model's translation may be shown at all: every number, every grade and every acronym of the
 * official text must still be there. It says nothing about the wording, so the official
 * text always stays in view beside a translation.
 */
export function keepsFacts(source: string, translated: string, from: 'ms' | 'en' = 'ms'): boolean {
  if (!translated || translated.includes('\n') || translated.toLowerCase() === source.toLowerCase()) return false;
  // A small model sometimes slips into another script, or leaves brackets of its own around a word.
  if (/[^\P{L}\p{Script=Latin}]/u.test(translated.replace(/[µα-ωΑ-Ω]/g, '')) || (/[[\]]/.test(translated) && !/[[\]]/.test(source))) return false;
  const ratio = translated.length / source.length;
  // A single word can grow a lot ("Guru", "Teacher"); a sentence cannot.
  if (source.length > 20 ? ratio < 0.4 || ratio > 2.5 : ratio < 0.25 || ratio > 5) return false;
  if (sorted(source, /\d+(?:[.,]\d+)*/g) !== sorted(translated, /\d+(?:[.,]\d+)*/g)) return false;
  const grades = { ms: /\bgred\s+[A-G][+-]?/gi, en: /\bgrade\s+[A-G][+-]?/gi };
  if (sorted(source, grades[from]) !== sorted(translated, grades[from === 'ms' ? 'en' : 'ms'])) return false;
  const acronyms = [...source.matchAll(/\(([A-Z][A-Za-z]*[A-Z])\)/g)].map((m) => m[1]!).filter((a) => a !== 'PNGK' && a !== 'CGPA');
  return acronyms.every((a) => translated.includes(a));
}

/** A line that is only an institution's name ("Universiti Malaysia Perlis (UniMAP)"): a name is never translated. */
export const isInstitutionName = (text: string) => /^(?:Universiti|Politeknik|Kolej|Institut)(?: \(?\p{Lu}[\p{L}'’.-]*\)?)+$/u.test(text);

/** A short name with no common Malay or English word in it ("Hepatitis B"), which reads the same in both languages. */
export const sameInBoth = (text: string) => text.length <= 120 && text.toLowerCase().split(/[^a-z-]+/).every((w) => !MALAY.test(w) && !/^(?:sekurang|peringkat|pelajar|program|ujian|temu|duga|sihat|kesihatan)$/.test(w));

const MALAY = /^(?:ijazah|sarjana|muda|asasi|sijil|aliran|dengan|kepujian|dan|atau|dalam|bagi|pada|di|yang|sains|kejuruteraan|pengajian|pengurusan|teknologi|pendidikan|gred|sekurang-kurangnya|mendapat|memiliki|mempunyai|lulus|calon|mata|pelajaran|matapelajaran|tidak)$/;
const ENGLISH = /^(?:bachelor|master|foundation|certificate|stream|with|honours|hons|and|or|in|at|of|the|for|science|engineering|studies|management|technology|education|grade|least|obtain|have|pass|candidates?|subjects?|not)$/;

/** The language a text is written in, from its common words. BM when unsure: nearly every official source is in BM. */
export function languageOf(text: string): 'ms' | 'en' {
  const words = text.toLowerCase().split(/[^a-z-]+/);
  const count = (pattern: RegExp) => words.filter((w) => pattern.test(w)).length;
  return count(ENGLISH) > count(MALAY) ? 'en' : 'ms';
}
