/**
 * Repairs the layout of text copied from an official source (ePanduan, a prospectus), so a person can read it: lists
 * that repeat themselves, a word cut off at the end, "Dan" in the middle of a name, capitals throughout, bullets run
 * into one paragraph. Only the layout: wording, spelling, numbers and grades stay as the source wrote them.
 * Tidying tidy text changes nothing.
 */

/** Short names whose letters mean nothing else, whatever case the source used. */
const NAMES = [
  'ABRSM', 'ATCL', 'BERNAS', 'CAD', 'CGI', 'CNC', 'FAMA', 'FELDA', 'FRIM', 'GIS', 'HIV', 'HSE', 'HVAC', 'IoT', 'IPTA', 'IPTS', 'KPM', 'LCM', 'LKIM', 'LTCL', 'MARDI', 'MPOB', 'MUET', 'NGO', 'NLP',
  'PCB', 'PETRONAS', 'PR1MA', 'PTD', 'PTN', 'QA', 'QC', 'R&D', 'RF', 'SIRIM', 'SPM', 'STPM', 'TCL', 'TESL', 'TESOL', 'TV', 'UX',
];
/** Also ordinary words in small letters ("it", "aids"): kept only when a text in capitals is put in sentence case. */
const IN_CAPITALS = [...NAMES, 'AI', 'AIDS', 'CAM', 'CEO', 'EHS', 'EMS', 'HR', 'ICT', 'IT', 'STEM', 'UDA', 'UI', 'Arab', 'Cina', 'Holdings', 'Inggeris', 'Islam', 'Malaysia', 'Melayu', 'Tamil'];
const spelling = (names: string[]) => new Map(names.map((n) => [n.toUpperCase(), n]));
const ALWAYS = spelling(NAMES);
const CAPITALS = spelling(IN_CAPITALS);
const spell = (text: string, names: ReadonlyMap<string, string>) => text.replace(/[A-Za-z][A-Za-z0-9&]*/g, (w) => names.get(w.toUpperCase()) ?? w);

const spaces = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[ \s]+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+([),;:]|\.(?!\w))/g, '$1')
    .replace(/([a-zA-Z])\((?=[a-z]{3,})/g, '$1 (')
    .replace(/,(?=[A-Za-z])/g, ', ')
    // "A/ B" and "A /B"; "dan/atau" and "Buyer/Planner" are written closed up and stay.
    .replace(/\s*\/\s+|\s+\/\s*/g, ' / ')
    .replace(/\b([Ss]ub)- (?=[a-z])/g, '$1-')
    .trim();

/** "Aural Dan Teori Muzik" → "Aural dan Teori Muzik", "Seni Halus 3d" → "Seni Halus 3D", "Usul Al-din" → "Usul Al-Din". */
const letters = (text: string) =>
  spell(text, ALWAYS)
    .replace(/(?<=[A-Za-z0-9&)] )(Dan|Atau|Dengan|Dalam|Of|And|In|For|To)(?= [A-Z0-9(])/g, (w) => w.toLowerCase())
    .replace(/\b([23])d\b/g, '$1D')
    .replace(/\bAl-(?: (?=[A-Z'a-z]))?('?)([A-Za-z])/g, (_, mark: string, c: string) => `Al-${mark}${c.toUpperCase()}`);

/**
 * One list of alternatives ("A / B / C") with each named once. ePanduan sometimes writes the same list several times
 * over and cuts it at a fixed length, so the last name may be half a word: it is dropped when the earlier round shows
 * which name it was.
 */
function alternatives(text: string): string {
  const items = text.split(' / ').map((x) => x.replace(/\s*\/$/, '').trim()).filter((x) => x && x !== '/');
  const key = (x: string) => x.toLowerCase();
  const unique = items.filter((x, i) => items.findIndex((y) => key(y) === key(x)) === i);
  if (unique.length < items.length) {
    const last = items.at(-1)!;
    const before = items.findIndex((x) => key(x) === key(items.at(-2)!));
    const whole = items[before + 1];
    if (whole && before + 1 < items.length - 1 && key(whole) !== key(last) && key(whole).startsWith(key(last))) unique.splice(unique.indexOf(last), 1);
  }
  return unique.join(' / ');
}

const lists = (text: string) => {
  const at = text.lastIndexOf(': ') + 1;
  const stop = text.endsWith('.') ? '.' : '';
  const list = text.slice(at, stop ? -1 : undefined);
  if (!list.includes(' / ') && !list.endsWith('/')) return text;
  return `${text.slice(0, at)}${at ? ' ' : ''}${list.trim().split(/;\s+/).map(alternatives).filter(Boolean).join('; ')}${stop}`;
};

/** Written in capitals throughout: "PEGAWAI TANAH (PTD)", not "SPM" or "UiTM". */
const shouted = (text: string) => text.length >= 8 && /[A-Z]{4}/.test(text) && (text.match(/[a-z]/g)?.length ?? 0) <= 2;
const sentenceCase = (text: string) => spell(text.toLowerCase(), CAPITALS).replace(/(^[^a-zA-Z]*|[.!?] )([a-z])/g, (_, before: string, c: string) => before + c.toUpperCase());

/** One official sentence (an entry requirement, the fees) on one line. */
export const tidyOfficialText = (text: string): string => lists(letters(spaces(text)));

/** A programme's official note: each bullet on its own line, capitals in sentence case. */
export function tidyNote(text: string): string {
  return text
    .replace(/\s*•[ \t]*/g, '\n• ')
    .split('\n')
    .flatMap((line) => {
      // "…berikut: - HIV / AIDS - Hepatitis B - Epilepsi Calon …": a list run into its paragraph.
      const at = line.search(/: - /);
      if (at < 0 || (line.slice(at).match(/ - /g)?.length ?? 0) < 2) return [line];
      const [, ...items] = line.slice(at).split(/ - /);
      return [line.slice(0, at + 1), ...items.flatMap((x) => x.split(/ (?=Calon (?:tidak|mesti|perlu))/).map((y, i) => (i ? y : `- ${y}`)))];
    })
    .map((line) => tidyOfficialText(shouted(line) ? sentenceCase(line) : line))
    .filter((line, i, all) => line !== '•' && (line || (i > 0 && all[i - 1])))
    .join('\n')
    .trim();
}

/** One career from a programme's official list; empty when only a leftover of cutting the list ("etc.)"). */
export function tidyCareer(text: string): string {
  let out = tidyOfficialText(shouted(text) ? sentenceCase(text) : text)
    .replace(/^[•\-*\s]+/, '')
    .replace(/[\s,;.:]+$/, '');
  if ((out.match(/\)/g)?.length ?? 0) > (out.match(/\(/g)?.length ?? 0)) out = out.replace(/\)(?=[^)]*$)/, '').replace(/[\s,;.]+$/, '');
  if (/^(?:etc|dll|dsb|dan lain-lain)?$/i.test(out)) return '';
  return out.charAt(0).toUpperCase() + out.slice(1);
}
