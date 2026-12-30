import { StudyFields, studyField, studyFieldOf, type ProgramSummary, type PublishedRequirement, type RequirementRuleDto, type StudyFieldGroup } from '@edulaunch/contracts';
import { NO_SKILLS, type SkillsCourse, type SkillsList } from '../../recommendations/application/ports.js';
import type { Riasec } from '../../recommendations/domain/scoring.js';

export interface SubjectInfo {
  id: string;
  name: string;
  nameEn: string | null;
  qualification: string;
}

export interface CatalogueData {
  programmes: ProgramSummary[];
  requirements: PublishedRequirement[];
  subjects: SubjectInfo[];
  fields: Array<{ id: string; nameEn: string | null; riasecWeights: Riasec | null }>;
  necFields: ReadonlyMap<string, string | null>;
  /** JPK's skills courses; none when the content service has not read them. */
  skills?: SkillsList;
}

/** An SPM subject a field's programmes ask for. */
export interface KeySubject {
  subjectId: string;
  /** Of the field's programmes that publish SPM conditions, the share that name it (0–1). */
  share: number;
  /** The grade most of them ask at least. */
  usual: string;
  /** The grade that meets three in four of them. */
  demanding: string;
  /** Named alone by most ("Gred B dalam Biologi"), not only as one of a list to choose from. */
  must: boolean;
}

export interface FieldProgrammes {
  key: string;
  degrees: ProgramSummary[];
  /** Its own first, then those of other fields that also prepare for it. */
  diplomas: ProgramSummary[];
  certificates: ProgramSummary[];
  /** Skills courses (SKM, DKM) and Kolej Vokasional courses that belong to it or also prepare for it. */
  skills: SkillsCourse[];
  colleges: ProgramSummary[];
  /** Foundations that prepare for it: its own, and the general ones whose stream its degrees accept. */
  foundations: ProgramSummary[];
  /** NEC codes of its programmes, the most used first (for careers). */
  necCodes: string[];
  keySubjects: KeySubject[];
}

/** The candidate categories ePanduan publishes degree requirements under, by what the student studied. */
export const STREAMS: Record<string, string> = { S: 'stpm_science', A: 'stpm_arts', N: 'science', M: 'social_science', P: 'accounting', V: 'tvet' };
const categoryOf = (r: PublishedRequirement) => r.sourceCategory?.split(':')[1] ?? null;

const SPM_GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'G'];

/**
 * What a foundation prepares for, when its NEC code is general or stands for more than one field. From its name; the
 * general science and social science ones go by which degrees accept that stream. A house reading: universities accept
 * their own foundations first, so the roadmap tells the student to check with the university.
 */
const FOUNDATIONS: ReadonlyArray<{ name: RegExp; nec?: RegExp; keys?: string[]; groups?: StudyFieldGroup[]; stream?: 'N' | 'M' | 'V' }> = [
  { name: /TESL/i, keys: ['languages_linguistics', 'education'] },
  { name: /TVET/i, stream: 'V' },
  { name: /Pengajian Islam dan Sains/i, keys: ['islamic_studies'] },
  { name: /Syariah|Undang/i, keys: ['law'] },
  { name: /Perakaunan/i, keys: ['accounting', 'finance_banking'] },
  { name: /Kejuruteraan/i, groups: ['engineering'] },
  { name: /Komputer|Pengkomputeran|Teknologi Maklumat/i, groups: ['computing'] },
  { name: /Seni Bina/i, groups: ['built'] },
  { name: /Ekonomi|Pengurusan$|Pengurusan dan Strategi/i, groups: ['business'] },
  { name: /Agrisains|Pertanian/i, groups: ['agriculture'], keys: ['food_science', 'veterinary'] },
  { name: /Tamhidi Perubatan|Perubatan dan Sains Kesihatan/i, nec: /^0011/, groups: ['health'] },
  { name: /Sains Fizikal/i, nec: /^0011/, groups: ['engineering', 'computing', 'built'], keys: ['physics', 'chemistry', 'mathematics_statistics', 'earth_environment'] },
  { name: /Sains Fizikal/i, keys: ['physics', 'chemistry', 'mathematics_statistics'] },
  { name: /Sains Hayat/i, nec: /^0011/, groups: ['health', 'agriculture'], keys: ['biology_biotechnology', 'chemistry', 'food_science'] },
  { name: /Sains Sosial|Kemanusiaan/i, stream: 'M' },
  { name: /Asasi Sains$|STEM|pintar/i, stream: 'N' },
];
const foundationRule = (p: ProgramSummary) => FOUNDATIONS.find((f) => f.name.test(p.name) && (!f.nec || f.nec.test(p.necCode ?? '')));

/** The SPM subject a later one continues, where the names differ. */
const CONTINUES: Record<string, string> = { 'Matematik (T)': 'Matematik', 'Matematik (M)': 'Matematik', Mathematics: 'Matematik', 'Sejarah': 'Sejarah' };
/** The least SPM grade to continue a subject after SPM: a credit. EduLaunch's own cautious line, not an official one. */
const BASIS_GRADE = 'C';

/**
 * The published catalogue arranged by field of study, worked out once and shared by every student's roadmap. What a
 * field accepts (its routes, streams and subjects) is read from the requirements, so nothing about a field is typed
 * in by hand.
 */
export class CatalogueIndex {
  readonly subjects: ReadonlyMap<string, SubjectInfo>;
  readonly subjectNames: ReadonlyMap<string, string>;
  readonly fieldsOfStudy: ReadonlyMap<string, FieldProgrammes>;
  private readonly foundations: ProgramSummary[];
  /** Choices after Form 3: school subject packages, and Kolej Vokasional courses (taught at campuses). */
  readonly packages: ProgramSummary[];
  readonly collegeCourses: ProgramSummary[];
  /** Whether the Kolej Vokasional courses have been placed in fields. */
  readonly collegesPlaced: boolean;
  /** The field each Kolej Vokasional course belongs to, by name. */
  readonly collegeField: ReadonlyMap<string, string | null>;
  /** Whether JPK's skills courses could be read: without them an empty list says nothing about a field. */
  readonly skillsRead: boolean;
  private readonly byProgramme = new Map<string, PublishedRequirement[]>();
  private readonly doors = new Map<string, PublishedRequirement[]>();
  private readonly spmByName = new Map<string, string>();

  constructor(readonly data: CatalogueData) {
    this.subjects = new Map(data.subjects.map((s) => [s.id, s]));
    this.subjectNames = new Map(data.subjects.map((s) => [s.id, s.name]));
    for (const s of data.subjects) if (s.qualification === 'spm') this.spmByName.set(s.name, s.id);
    for (const r of data.requirements) {
      const list = this.byProgramme.get(r.programId);
      if (list) list.push(r);
      else this.byProgramme.set(r.programId, [r]);
    }
    const afterForm3 = data.programmes.filter((p) => p.studyLevel === 'form4_stream');
    this.collegeCourses = afterForm3.filter((p) => p.campuses.length > 0);
    this.packages = afterForm3.filter((p) => p.campuses.length === 0);

    const skills = data.skills ?? NO_SKILLS;
    this.skillsRead = skills.courses.length > 0;
    const collegeField = new Map(skills.colleges.map((c) => [c.name, c.field]));
    this.collegeField = collegeField;
    this.collegesPlaced = this.collegeCourses.some((p) => collegeField.get(p.name));

    const lists = { degree: 'degrees', diploma: 'diplomas', certificate: 'certificates' } as const;
    const placed = new Map<string, { degrees: ProgramSummary[]; diplomas: ProgramSummary[]; certificates: ProgramSummary[] }>();
    for (const p of data.programmes) {
      if (p.studyLevel !== 'degree' && p.studyLevel !== 'diploma' && p.studyLevel !== 'certificate') continue;
      const key = studyFieldOf(p);
      if (!key) continue;
      const entry = placed.get(key) ?? { degrees: [], diplomas: [], certificates: [] };
      entry[lists[p.studyLevel]].push(p);
      placed.set(key, entry);
    }
    // What also prepares for a field without belonging to it ("Diploma Sains Komputer" for software engineering).
    const related = new Map(skills.related.map((x) => [`${x.kind}|${x.name}`, new Set(x.fields)]));
    const leadsTo = (kind: 'programme' | 'course', name: string, key: string) => related.get(`${kind}|${name}`)?.has(key) ?? false;
    const also = (level: 'diploma' | 'certificate', key: string) => data.programmes.filter((p) => p.studyLevel === level && leadsTo('programme', p.name, key) && studyFieldOf(p) !== key);
    this.foundations = data.programmes.filter((p) => p.studyLevel === 'foundation');
    this.fieldsOfStudy = new Map(
      StudyFields.flatMap(({ key }) => {
        const own = placed.get(key);
        // Nothing to study after SPM is published in this field: it is not offered.
        if (!own || !(own.degrees.length || own.diplomas.length)) return [];
        const codes = new Map<string, number>();
        for (const p of [...own.degrees, ...own.diplomas]) if (p.necCode) codes.set(p.necCode, (codes.get(p.necCode) ?? 0) + 1);
        return [[key, {
          key,
          ...own,
          diplomas: [...own.diplomas, ...also('diploma', key)],
          certificates: [...own.certificates, ...also('certificate', key)],
          skills: skills.courses.filter((c) => c.field === key || leadsTo('course', c.name, key)),
          colleges: this.collegeCourses.filter((p) => collegeField.get(p.name) === key || leadsTo('course', p.name, key)),
          foundations: this.foundations.filter((f) => this.prepares(f, key, own.degrees)),
          necCodes: [...codes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code),
          keySubjects: this.subjectsAsked([...own.degrees, ...own.diplomas]),
        }] as const];
      }),
    );
  }

  requirements(programId: string): PublishedRequirement[] {
    return this.byProgramme.get(programId) ?? [];
  }

  spmSubject(name: string): string | null {
    return this.spmByName.get(name) ?? null;
  }

  /** The field's degrees that publish requirements for an entry route, and under which categories. */
  accepting(field: FieldProgrammes, route: string, categories?: readonly string[]): ProgramSummary[] {
    return field.degrees.filter((p) => this.requirements(p.id).some((r) => r.entryRoute === route && (!categories || categories.includes(categoryOf(r) ?? ''))));
  }

  /** How many of the field's degrees accept each stream of a route ("Sains 65, Sastera 1"), the most accepted first. */
  streams(field: FieldProgrammes, route: string, categories?: readonly string[]): Array<{ stream: string; count: number }> {
    const counts = new Map<string, number>();
    for (const p of field.degrees) {
      const seen = new Set(this.requirements(p.id).flatMap((r) => (r.entryRoute === route ? (categoryOf(r) ?? []) : [])));
      for (const c of seen) if (STREAMS[c] && (!categories || categories.includes(c))) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).map(([c, count]) => ({ stream: STREAMS[c]!, count }));
  }

  /**
   * What a degree asks of the SPM results of a student who comes through a route (matriculation or foundation, STPM),
   * one per category: the lines written on SPM subjects, and a credit in the SPM subject under each later one it
   * names. Biology at STPM cannot be taken without Biology in SPM, so a degree that asks for it is not open to a
   * student who never took it, even where its SPM lines are silent.
   */
  spmDoor(programId: string, route: string, categories?: readonly string[]): PublishedRequirement[] {
    const id = `${programId}|${route}|${categories?.join('') ?? ''}`;
    const known = this.doors.get(id);
    if (known) return known;
    const door = this.requirements(programId)
      .filter((r) => r.entryRoute === route && (!categories || categories.includes(categoryOf(r) ?? '')))
      .map((r) => this.onSpm(r));
    this.doors.set(id, door);
    return door;
  }

  /** The PNGK and MUET band the field's degrees ask on a route: the lowest, and what meets three in four of them. */
  numbers(field: FieldProgrammes, route: string): { cgpa: { lowest: number; demanding: number } | null; muet: { lowest: number; demanding: number } | null } {
    const of = (type: 'min_cgpa' | 'min_muet') => {
      const values = field.degrees
        .flatMap((p) => {
          // The easiest category of each programme, at its strictest line.
          const each = this.requirements(p.id).filter((r) => r.entryRoute === route).map((r) => Math.max(0, ...r.rules.flatMap((x) => (x.conditionType === type && x.minValue !== null ? [x.minValue] : []))));
          return each.length ? [Math.min(...each)] : [];
        })
        .filter((v) => v > 0)
        .sort((a, b) => a - b);
      return values.length ? { lowest: values[0]!, demanding: values[Math.ceil(values.length * 0.75) - 1]! } : null;
    };
    return { cgpa: of('min_cgpa'), muet: of('min_muet') };
  }

  /** A requirement cut down to what SPM results decide; the other lines wait for results the student does not have yet. */
  private onSpm(r: PublishedRequirement): PublishedRequirement {
    const groups = new Map<number, RequirementRuleDto[]>();
    for (const x of r.rules) groups.set(x.orGroup, [...(groups.get(x.orGroup) ?? []), x]);
    const rules = [...groups.values()].flatMap((group) => {
      const lines = group.map((x) => this.spmLine(x));
      // Alternatives of which one cannot be decided yet: the whole group waits.
      return lines.every((x) => x !== null) ? lines : [];
    });
    return { ...r, rules };
  }

  private spmLine(rule: RequirementRuleDto): RequirementRuleDto | null {
    switch (rule.conditionType) {
      case 'min_grade':
      case 'key_subject': {
        const under = rule.subjectId ? this.under(rule.subjectId) : null;
        if (!under) return null;
        return under === rule.subjectId ? rule : { ...rule, subjectId: under, minGrade: BASIS_GRADE };
      }
      case 'subjects_from_list': {
        const under = rule.subjectIds.map((id) => this.under(id));
        if (!under.length || under.some((id) => id === null)) return null;
        const own = rule.subjectIds.every((id, i) => id === under[i]);
        if (own) return rule;
        // "Biologi (Matrikulasi)" and "Biologi (Asasi)" are one subject at SPM.
        const subjectIds = [...new Set(under as string[])];
        return { ...rule, subjectIds, minGrade: BASIS_GRADE, minCount: Math.min(rule.minCount ?? 1, subjectIds.length) };
      }
      case 'min_credits':
        return /^SPM/i.test(rule.section ?? '') ? rule : null;
      default:
        return null;
    }
  }

  /** The SPM subject itself, or the one a later subject continues; null when there is none (Pengajian Am). */
  private under(subjectId: string): string | null {
    const subject = this.subjects.get(subjectId);
    if (!subject) return null;
    if (subject.qualification === 'spm') return subjectId;
    if (!['stpm', 'matriculation', 'foundation'].includes(subject.qualification)) return null;
    const name = subject.name.replace(/ \((STPM|Matrikulasi|Asasi)\)$/, '');
    return this.spmByName.get(CONTINUES[name] ?? name) ?? null;
  }

  /** A foundation for a whole stream ("Asasi Sains"), not for one kind of field. */
  isGeneral(foundation: ProgramSummary): boolean {
    return Boolean(foundationRule(foundation)?.stream);
  }

  private prepares(foundation: ProgramSummary, key: string, degrees: ProgramSummary[]): boolean {
    const rule = foundationRule(foundation);
    if (!rule) return studyFieldOf(foundation) === key;
    if (rule.keys?.includes(key) || rule.groups?.includes(studyField(key)!.group)) return true;
    if (!rule.stream) return false;
    const accepting = degrees.filter((p) => this.requirements(p.id).some((r) => r.entryRoute === 'matrikulasi' && categoryOf(r) === rule.stream)).length;
    return accepting > 0 && accepting >= degrees.length / 2;
  }

  /** SPM subjects the field's programmes name in their own conditions (Syarat Khas), counted once per programme. */
  subjectsAsked(programmes: ProgramSummary[]): KeySubject[] {
    const seen = new Map<string, { grades: number[]; must: number }>();
    let total = 0;
    for (const p of programmes) {
      const checks = this.requirements(p.id).filter((r) => ['spm', 'matrikulasi', 'stpm'].includes(r.entryRoute));
      if (!checks.length) continue;
      total++;
      const mine = new Map<string, { rank: number; must: boolean; written: boolean }>();
      // The lines as published; the others were made from later subjects (see spmLine).
      const lines = new Set(checks.flatMap((c) => c.rules));
      for (const r of checks.map((c) => (c.entryRoute === 'spm' ? c : this.onSpm(c)))) {
        for (const x of r.rules) {
          if (x.part !== 'special' || !x.minGrade) continue;
          const alone = r.rules.filter((y) => y.orGroup === x.orGroup).length === 1;
          const named = x.conditionType === 'subjects_from_list' ? x.subjectIds : x.subjectId ? [x.subjectId] : [];
          const rank = SPM_GRADES.indexOf(x.minGrade);
          if (rank < 0) continue;
          const must = x.conditionType === 'subjects_from_list' ? (x.minCount ?? 1) >= named.length : alone;
          for (const id of named) {
            if (this.subjects.get(id)?.qualification !== 'spm') continue;
            const before = mine.get(id);
            // A grade written for SPM stands before the credit assumed under a later subject.
            const written = lines.has(x);
            const grade = !before || (written && !before.written) ? rank : before.written && !written ? before.rank : Math.max(before.rank, rank);
            // Of several ways in, the easiest: what the student must reach at least.
            mine.set(id, { rank: grade, must: (before?.must ?? false) || must, written: written || (before?.written ?? false) });
          }
        }
      }
      for (const [id, { rank, must }] of mine) {
        const entry = seen.get(id) ?? { grades: [], must: 0 };
        entry.grades.push(rank);
        entry.must += must ? 1 : 0;
        seen.set(id, entry);
      }
    }
    return [...seen]
      .map(([subjectId, { grades, must }]) => {
        // Ranks run from the best grade (0): sorted from the easiest minimum to the hardest.
        const easiest = grades.slice().sort((a, b) => b - a);
        const at = (q: number) => SPM_GRADES[easiest[Math.max(0, Math.ceil(easiest.length * q) - 1)]!]!;
        return { subjectId, share: Math.round((grades.length / total) * 100) / 100, usual: at(0.5), demanding: at(0.75), must: must >= grades.length / 2 };
      })
      .sort((a, b) => Number(b.must) - Number(a.must) || b.share - a.share);
  }
}
