import { studyField, studyFieldOf, type ProgramSummary, type PublishedRequirement, type StudentSnapshot, type StudyFieldGroup } from '@edulaunch/contracts';
import { requirementsFor } from '../../eligibility/domain/entry-route.js';
import { Grade } from '../../eligibility/domain/grade.js';
import { FieldRelations, continuityLevel, continuityScore, type FieldMatch } from '../../recommendations/domain/continuity.js';
import { MatchScorer, activityNudges, fitLevel, interestFit, nudgedFit, sharedTypes, type FitLevel, type Riasec, type RiasecType } from '../../recommendations/domain/scoring.js';
import { programmeProfile, specialisationOf } from '../../recommendations/domain/specialisation.js';
import type { SkillsCourse } from '../../recommendations/application/ports.js';
import type { CatalogueIndex, FieldProgrammes, KeySubject } from './catalogue-index.js';
import { Checker } from './checker.js';
import { GraphBuilder, type RoadmapGraph } from './graph.js';
import { shortName, words } from './names.js';
import { planTargets, type TargetPlan } from './planner.js';
import { ENTRY_ROUTE, UnverifiedQualifications, leadsToWork, type Qualification, type UnverifiedQualification } from './progression.js';
import { RouteFinder, type FieldRoute, type Standing } from './routes.js';

/** Why a field is suggested, as data; the web app words it in the reader's language. */
export type Reason =
  | { code: 'interest'; level: FitLevel; types: RiasecType[] }
  | { code: 'strengths'; subjects: Array<{ subjectId: string; grade: string }> }
  | { code: 'continues'; level: 'high' | 'medium'; name: string }
  | { code: 'standing'; standing: Standing }
  | { code: 'improve'; subjects: string[] };

export interface FieldSummary {
  key: string;
  group: StudyFieldGroup;
  /** Interest fit, when the student has taken the interest test. */
  interest: FitLevel | null;
  standing: FieldRoute['standing'];
  /** The route that gives that standing; null when none is supported for this student. */
  route: Qualification | null;
}

export interface Direction {
  kind: 'best' | 'alternative' | 'aspirational';
  field: string;
  reasons: Reason[];
}

/** A choice after Form 3: a school subject package or a Kolej Vokasional course. */
export interface StreamOption {
  programId: string;
  name: string;
  kind: 'school' | 'college';
  /** Against the published criteria after Form 3; null when the student has no school results yet. */
  standing: 'eligible' | 'almost' | 'not_yet' | null;
  /** School packages: the field's degrees whose SPM subject conditions its subjects can meet. */
  opens: { open: number; total: number } | null;
}

/** A kind of foundation, certificate, diploma or degree, whichever institutions teach it: the roadmap names none. */
export interface ProgrammeKind {
  name: string;
  /** One of the published names it stands for, whole (for its translation). */
  source: string;
  /** The best the student stands among the programmes of this name; null when no SPM results decide it. */
  standing: 'eligible' | 'almost' | 'not_yet' | null;
  /** The field it belongs to, when that is another one: it also prepares for the chosen field. */
  from: string | null;
}

/** A skills course at the levels it is taught, SKM (1 to 3) or DKM (4). */
export interface SkillsKind {
  qualification: 'skm' | 'dkm';
  name: string;
  levels: number[];
  /** JPK-accredited centres that teach it now, at its most taught level. */
  centres: number;
  /** The field it belongs to, when that is another one: it also prepares for the chosen field. */
  from: string | null;
}

export interface FieldRoadmap {
  key: string;
  routes: FieldRoute[];
  graph: RoadmapGraph;
  targets: TargetPlan | null;
  streams: StreamOption[];
  foundations: ProgrammeKind[];
  diplomas: ProgrammeKind[];
  certificates: ProgrammeKind[];
  degrees: ProgrammeKind[];
  /** Skills courses of the field, SKM (levels 1 to 3) and DKM (4), one per name. */
  skills: SkillsKind[];
  /** Kolej Vokasional courses of the field. */
  colleges: Array<{ programId: string; name: string; from: string | null }>;
  keySubjects: KeySubject[];
  necCodes: string[];
}

export interface Roadmap {
  stage: Qualification;
  /** The student is on an SPM-equivalent or pre-university qualification no verified requirement is held for. */
  unverified: boolean;
  isTargetBased: boolean;
  /** What the student has not filled in, most useful first. */
  missing: Array<'results' | 'spm' | 'interest' | 'cgpa' | 'muet' | 'study'>;
  picks: Direction[];
  fields: FieldSummary[];
  selected: FieldRoadmap | null;
}

/** Similarity of texts from the language model on this server, already on a 0–1 scale; empty when it is off. */
export interface Meaning {
  /** By degree id: how close its name is to what the student studied. */
  prior: ReadonlyMap<string, number>;
  /** By course id: how close a Kolej Vokasional course is to the selected field. */
  courses: ReadonlyMap<string, number>;
}
export const NO_MEANING: Meaning = { prior: new Map(), courses: new Map() };

export function stageOf(snapshot: Pick<StudentSnapshot, 'educationLevel' | 'higherQualification'>, viewAs: UnverifiedQualification | null = null): Qualification {
  if (viewAs) return viewAs;
  switch (snapshot.educationLevel) {
    case 'form1_3':
      return 'lower_secondary';
    case 'form4_5':
      return 'upper_secondary';
    case 'after_spm':
      return 'spm';
    case 'after_certificate':
      return snapshot.higherQualification ?? 'certificate';
    default:
      return snapshot.higherQualification ?? 'stpm';
  }
}

/** Form 1–3 subjects that build up to an SPM subject. KPM's Form 1–3 Science covers all three pure sciences. */
const SCHOOL_BASIS: Record<string, string> = {
  Fizik: 'Sains', Kimia: 'Sains', Biologi: 'Sains', 'Matematik Tambahan': 'Matematik', 'Sains Komputer': 'Asas Sains Komputer',
  'Reka Cipta': 'Reka Bentuk dan Teknologi', 'Grafik Komunikasi Teknikal': 'Reka Bentuk dan Teknologi',
  'Prinsip Perakaunan': 'Matematik', Ekonomi: 'Matematik',
};

/**
 * The electives of KPM's Form 4 packages (Surat Siaran KPM), to try a package against real conditions. Two science
 * subjects of STEM B are the student's choice, so each pair is tried.
 */
const CORE = ['Bahasa Melayu', 'Bahasa Inggeris', 'Matematik', 'Sejarah', 'Pendidikan Islam'];
const APPLIED = [['Sains Komputer', 'Reka Cipta', 'Grafik Komunikasi Teknikal'], ['Pertanian', 'Sains Rumah Tangga', 'Sains Sukan']];
const PACKAGES: ReadonlyArray<{ name: RegExp; combinations: string[][] }> = [
  { name: /STEM A\b/i, combinations: [['Fizik', 'Kimia', 'Biologi', 'Matematik Tambahan']] },
  { name: /STEM B\b/i, combinations: [['Fizik', 'Kimia'], ['Kimia', 'Biologi'], ['Fizik', 'Biologi']].map((pair) => [...pair, 'Matematik Tambahan', 'Sains Komputer']) },
  { name: /STEM C1\b/i, combinations: APPLIED.map((electives) => ['Sains', ...electives]) },
  { name: /STEM C2\b/i, combinations: [['Sains']] },
  { name: /Sastera/i, combinations: [
      ['Sains', 'Prinsip Perakaunan', 'Ekonomi', 'Perniagaan', 'Pendidikan Seni Visual', 'Geografi'],
      ['Sains', 'Bahasa Arab', 'Pendidikan Syariah Islamiah', 'Pendidikan Al-Quran dan As-Sunnah', 'Tasawwur Islam'],
      ['Sains', 'Pendidikan Muzik', 'Pendidikan Seni Visual', 'Kesusasteraan Melayu Komunikatif'],
    ] },
];

/** Institution and campus marks at the end of a published name: "(UiTM)", "(Kampus Bintulu, Sarawak)", " UKM", " / Foundation in…". */
/** The same for degrees, and the "with Honours" nearly every one of them carries. What is left still begins the published name, so it can be searched for. */
const ownFirst = (a: { from: string | null }, b: { from: string | null }) => Number(a.from !== null) - Number(b.from !== null);
const KIND_RANK = { eligible: 0, almost: 1, not_yet: 2 } as const;

const MAX_COURSES = 3;
const RANK: Record<FieldRoute['standing'], number> = { eligible: 0, almost: 1, verify: 2, no_results: 2, not_yet: 3 };
/** A strength from this share of the scale: B and above, in SPM (ten grades) and in school results (six). */
const STRONG = { spm: 0.55, school: 0.75 };

interface Assessed extends FieldSummary {
  data: FieldProgrammes;
  fit: number;
  shared: RiasecType[];
  score: number;
  routes: FieldRoute[];
  continuity: { level: FitLevel; match: FieldMatch | null } | null;
}

/** Builds one student's roadmap. Pure: everything it needs is passed in, so each kind of student can be tested. */
export class RoadmapBuilder {
  private readonly scorer = new MatchScorer();
  private readonly checker: Checker;
  private readonly stage: Qualification;
  private readonly unverified: boolean;
  private readonly finder: RouteFinder;
  private readonly weights: ReadonlyMap<string, Riasec | null>;
  private readonly nudges: Map<string, number>;
  private readonly relations: FieldRelations;

  constructor(
    private readonly index: CatalogueIndex,
    private readonly snapshot: StudentSnapshot,
    options: { viewAs?: UnverifiedQualification | null; activityFields?: ReadonlyMap<string, string> } = {},
    private readonly meaning: Meaning = NO_MEANING,
  ) {
    this.stage = stageOf(snapshot, options.viewAs ?? null);
    this.unverified = (UnverifiedQualifications as readonly string[]).includes(this.stage) || this.stage === 'a_level';
    this.checker = new Checker({ snapshot, subjectNames: index.subjectNames, necField: index.data.necFields });
    this.finder = new RouteFinder(index, this.checker, this.stage, {
      spm: snapshot.grades.some((g) => (g.scale ?? snapshot.gradeScale) === 'spm'),
      cgpa: snapshot.cgpa !== null,
      muet: snapshot.muetBand !== null,
      verified: !this.unverified,
    });
    this.weights = new Map(index.data.fields.map((f) => [f.id, f.riasecWeights]));
    this.nudges = snapshot.riasec ? activityNudges(snapshot.activityRatings ?? [], options.activityFields ?? new Map()) : new Map();
    this.relations = new FieldRelations(index.data.fields);
  }

  build(wanted: string | null = null): Roadmap {
    const assessed = [...this.index.fieldsOfStudy.values()].map((f) => this.assess(f)).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
    const picks = this.picks(assessed);
    // The field the student asked for (or saved) comes first; a field with nothing published is not guessed at.
    const key = assessed.some((a) => a.key === wanted) ? wanted! : (picks[0]?.field ?? null);
    const chosen = assessed.find((a) => a.key === key);
    return {
      stage: this.stage,
      unverified: this.unverified,
      isTargetBased: this.snapshot.isTargetBased,
      missing: this.missing(),
      picks,
      fields: assessed.map(({ key: k, group, interest, standing, route }) => ({ key: k, group, interest, standing, route })),
      selected: chosen ? this.detail(chosen) : null,
    };
  }

  private get school(): boolean {
    return this.stage === 'lower_secondary';
  }

  private get strong(): number {
    return this.school ? STRONG.school : STRONG.spm;
  }

  private missing(): Roadmap['missing'] {
    const { snapshot: s } = this;
    const out: Roadmap['missing'] = [];
    if (this.unverified && this.stage !== 'a_level') return s.riasec ? [] : ['interest'];
    const hasSpm = s.grades.some((g) => (g.scale ?? s.gradeScale) === 'spm');
    if (s.educationLevel === 'form1_3' || s.educationLevel === 'form4_5' || s.educationLevel === 'after_spm') {
      if (!s.grades.length) out.push('results');
    } else {
      if (!hasSpm) out.push('spm');
      if (['stpm', 'matriculation', 'foundation', 'diploma', 'dvm'].includes(this.stage) && s.cgpa === null) out.push('cgpa');
      if (s.educationLevel === 'after_preu' && s.muetBand === null) out.push('muet');
      if (['certificate', 'svm', 'skm', 'diploma', 'dvm', 'dkm'].includes(this.stage) && !s.priorStudy) out.push('study');
    }
    if (!s.riasec) out.push('interest');
    return out;
  }

  // ---- how well each field suits the student ----

  private assess(data: FieldProgrammes): Assessed {
    const { riasec } = this.snapshot;
    const programmes = data.degrees.length ? data.degrees : data.diplomas;
    // The same interest match as the programme recommendations, averaged over the field's programmes.
    const matches = programmes.map((p) => this.interestOf(p));
    const fit = matches.reduce((sum, m) => sum + m.fit, 0) / matches.length;
    const closest = matches.reduce((a, b) => (Math.abs(b.fit - fit) < Math.abs(a.fit - fit) ? b : a));
    const continuity = this.continuityOf(data);
    const routes = this.finder.find(data);
    const best = routes[0] ?? null;
    return {
      key: data.key,
      group: studyField(data.key)!.group,
      data,
      fit,
      interest: riasec ? fitLevel(fit) : null,
      shared: sharedTypes(riasec, closest.weights),
      score: this.scorer.score({ interestFit: fit, academicStrength: this.strengthIn(data), continuity: continuity?.score ?? null, offerChance: 'no_data', preferenceSignal: 0 }),
      routes,
      standing: best?.standing ?? 'verify',
      route: best?.key ?? null,
      continuity,
    };
  }

  private interestOf(p: ProgramSummary): { fit: number; weights: Riasec | null } {
    const { riasec } = this.snapshot;
    const specialisation = specialisationOf(p.name);
    const options = p.fieldIds.map((id) => {
      const weights = programmeProfile(this.weights.get(id) ?? null, specialisation);
      return { weights, fit: nudgedFit(interestFit(riasec, weights), this.nudges.get(id)) };
    });
    if (!options.length) options.push({ weights: specialisation?.weights ?? null, fit: interestFit(riasec, specialisation?.weights ?? null) });
    return options.reduce((a, b) => (b.fit > a.fit ? b : a));
  }

  /** The student's average in the SPM subjects the field asks for (or the school subjects under them), 0–1. */
  private strengthIn(data: FieldProgrammes): number {
    const asked = new Set(data.keySubjects.filter((k) => k.share >= 0.3).map((k) => this.basisOf(k.subjectId)));
    const of = (grades: StudentSnapshot['grades']) => {
      const values = grades.map((g) => Grade.of(g.scale ?? this.snapshot.gradeScale, g.grade).normalised);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    return of(this.snapshot.grades.filter((g) => asked.has(g.subjectId))) ?? of(this.snapshot.grades) ?? 0;
  }

  /** The subject in the student's own results that stands for an SPM subject: itself, or the Form 1–3 one under it. */
  private basisOf(spmSubjectId: string): string {
    if (!this.school) return spmSubjectId;
    const name = this.index.subjects.get(spmSubjectId)?.name ?? '';
    const school = `${SCHOOL_BASIS[name] ?? name} (sekolah)`;
    return [...this.index.subjects.values()].find((s) => s.qualification === 'school' && s.name === school)?.id ?? spmSubjectId;
  }

  private continuityOf(data: FieldProgrammes): { score: number; level: FitLevel; match: FieldMatch | null } | null {
    const prior = this.snapshot.priorStudy ?? null;
    if (!prior || this.snapshot.educationLevel === 'form1_3' || this.snapshot.educationLevel === 'form4_5' || this.snapshot.educationLevel === 'after_spm') return null;
    const same = prior.necCode ? studyFieldOf({ name: prior.programmeName ?? '', necCode: prior.necCode }) : null;
    let match: FieldMatch | null = null;
    let text: number | null = null;
    for (const p of data.degrees.length ? data.degrees : data.diplomas) {
      const m = this.relations.match({ fieldId: prior.fieldId, stream: prior.stream }, p.fieldIds, p.necCode);
      if (m === 'same' || (m === 'related' && match !== 'same') || match === null) match = m;
      const similar = this.meaning.prior.get(p.id);
      if (similar !== undefined) text = Math.max(text ?? 0, similar);
    }
    // The student's own field of study, known by its NEC code, is the surest continuation.
    if (same) match = same === data.key ? 'same' : match === 'same' ? 'related' : match;
    const score = continuityScore(match, text);
    return score === null ? null : { score, level: continuityLevel(score), match };
  }

  // ---- three directions ----

  private picks(fields: Assessed[]): Direction[] {
    // Neither results nor interests: any order would be a guess, so none is offered.
    if (!this.snapshot.riasec && !this.snapshot.grades.length && !this.snapshot.priorStudy) return [];
    const open = fields.filter((f) => f.route !== null);
    const reachable = (f: Assessed) => RANK[f.standing] <= RANK.verify && !f.routes[0]!.narrow;
    // Within reach and of real interest first; then within reach; then whatever a route leads to.
    const best = open.find((f) => reachable(f) && f.interest === 'high') ?? open.find(reachable) ?? open[0];
    if (!best) return [];
    const picks: Direction[] = [this.pick('best', best)];
    // An alternative is a real change of direction, not the neighbour of the first choice.
    const elsewhere = open.filter((f) => f.group !== best.group && reachable(f));
    const alternative = elsewhere.find((f) => f.interest === 'high') ?? elsewhere[0];
    if (alternative) picks.push(this.pick('alternative', alternative));
    const used = new Set(picks.map((p) => p.field));
    // Aspirational: what the student would enjoy most but cannot enter yet.
    const ahead = (f: Assessed) => (this.school ? this.weakIn(f.data).length > 0 : f.standing === 'not_yet' || (f.standing === 'almost' && best.standing === 'eligible') || f.routes[0]!.narrow);
    const wished = open.filter((f) => !used.has(f.key) && ahead(f) && (f.interest === 'high' || (f.interest === 'medium' && best.interest !== 'high'))).sort((a, b) => b.fit - a.fit || b.score - a.score);
    if (wished[0]) picks.push(this.pick('aspirational', wished[0]));
    return picks;
  }

  private pick(kind: Direction['kind'], f: Assessed): Direction {
    const reasons: Reason[] = [];
    if (f.interest && f.interest !== 'low') reasons.push({ code: 'interest', level: f.interest, types: f.shared });
    const name = this.snapshot.priorStudy?.programmeName ?? this.snapshot.priorStudy?.fieldName ?? null;
    if (f.continuity && f.continuity.level !== 'low' && name) reasons.push({ code: 'continues', level: f.continuity.level, name });
    const strengths = this.strongIn(f.data);
    if (strengths.length) reasons.push({ code: 'strengths', subjects: strengths });
    if (!this.school) reasons.push({ code: 'standing', standing: f.standing });
    else {
      const weak = this.weakIn(f.data);
      if (weak.length) reasons.push({ code: 'improve', subjects: weak });
    }
    return { kind, field: f.key, reasons };
  }

  private graded(data: FieldProgrammes) {
    const ids = [...new Set(data.keySubjects.filter((k) => k.share >= 0.3).map((k) => this.basisOf(k.subjectId)))];
    return ids.flatMap((id) => {
      const g = this.snapshot.grades.find((x) => x.subjectId === id);
      return g ? [{ subjectId: id, grade: g.grade, value: Grade.of(g.scale ?? this.snapshot.gradeScale, g.grade).normalised }] : [];
    });
  }

  private strongIn(data: FieldProgrammes) {
    return this.graded(data)
      .filter((g) => g.value >= this.strong)
      .sort((a, b) => b.value - a.value)
      .slice(0, 3)
      .map(({ subjectId, grade }) => ({ subjectId, grade }));
  }

  private weakIn(data: FieldProgrammes): string[] {
    return this.graded(data)
      .filter((g) => g.value < this.strong)
      .sort((a, b) => a.value - b.value)
      .slice(0, 2)
      .map((g) => g.subjectId);
  }

  // ---- one field in detail ----

  private detail(f: Assessed): FieldRoadmap {
    const streams = this.school ? this.streams(f) : [];
    return {
      key: f.key,
      routes: f.routes,
      graph: this.graph(f, streams),
      targets: this.targets(f, streams),
      streams,
      foundations: this.kinds(f.key, f.data.foundations),
      diplomas: this.kinds(f.key, f.data.diplomas),
      certificates: this.kinds(f.key, f.data.certificates),
      degrees: this.degreeKinds(f.key, f.data.degrees),
      skills: this.skillsKinds(f.key, f.data.skills),
      colleges: f.data.colleges.map((p) => ({ programId: p.id, name: p.name, from: this.collegeFrom(f.key, p.name) })).sort((a, b) => ownFirst(a, b) || a.name.localeCompare(b.name)),
      keySubjects: f.data.keySubjects.filter((k) => k.share >= 0.3).slice(0, 8),
      necCodes: f.data.necCodes.slice(0, 3),
    };
  }

  /**
   * Programmes as kinds, one per name, the best to suggest first: within the student's reach (met or almost), then the
   * field's own before the related ones, then named after the field, then made for fields like it and not for a whole stream, then by standing, then the most taught.
   */
  private kinds(
    field: string,
    programmes: ProgramSummary[],
    rulesOf: ((p: ProgramSummary) => PublishedRequirement[]) | null = (p) => requirementsFor(this.index.requirements(p.id), this.snapshot),
  ): ProgrammeKind[] {
    const { snapshot } = this;
    const judged = rulesOf !== null && !this.unverified && !this.school && snapshot.grades.some((g) => (g.scale ?? snapshot.gradeScale) === 'spm');
    const kinds = new Map<string, ProgrammeKind>();
    const places = new Map<string, number>();
    const specific = new Set<string>();
    for (const p of programmes) {
      const name = shortName(p);
      const standing = judged ? (this.checker.best(rulesOf(p))?.status ?? null) : null;
      const main = studyFieldOf(p);
      const from = p.studyLevel === 'foundation' || main === field ? null : main;
      const known = kinds.get(name) ?? { name, source: p.name, standing: null, from };
      const better = standing !== null && (known.standing === null || KIND_RANK[standing] < KIND_RANK[known.standing]);
      kinds.set(name, { ...known, standing: better ? standing : known.standing, from: from && known.from });
      places.set(name, (places.get(name) ?? 0) + 1);
      if (!this.index.isGeneral(p)) specific.add(name);
    }
    const rank = (k: ProgrammeKind) => (k.standing ? KIND_RANK[k.standing] : 3);
    const reach = (k: ProgrammeKind) => Math.max(rank(k), KIND_RANK.almost);
    const asked = words(studyField(field)!.ms);
    const named = (k: ProgrammeKind) => words(k.name).filter((w) => asked.includes(w)).length;
    return [...kinds.values()].sort((a, b) =>
      reach(a) - reach(b) || ownFirst(a, b) || named(b) - named(a) || Number(specific.has(b.name)) - Number(specific.has(a.name)) || rank(a) - rank(b) || places.get(b.name)! - places.get(a.name)! || a.name.localeCompare(b.name));
  }

  /**
   * Degrees by name. Judged on the SPM results for a student who will come through a foundation, matriculation or STPM,
   * and on everything for one who holds such a qualification. Nothing is said to the others: only general conditions
   * are published for diploma, DVM and DKM holders.
   */
  private degreeKinds(field: string, degrees: ProgramSummary[]): ProgrammeKind[] {
    const { snapshot } = this;
    const route = ENTRY_ROUTE[this.stage];
    let rulesOf: ((p: ProgramSummary) => PublishedRequirement[]) | null = null;
    if (this.stage === 'spm' || this.stage === 'upper_secondary') rulesOf = (p) => [...this.index.spmDoor(p.id, 'matrikulasi'), ...this.index.spmDoor(p.id, 'stpm')];
    else if (['foundation', 'matriculation', 'stpm'].includes(this.stage) && snapshot.cgpa !== null && snapshot.muetBand !== null) rulesOf = (p) => this.index.requirements(p.id).filter((r) => r.entryRoute === route);
    return this.kinds(field, degrees, rulesOf);
  }

  private collegeFrom(field: string, name: string): string | null {
    const main = this.index.collegeField.get(name) ?? null;
    return main === field ? null : main;
  }

  /** The field's own first, then the most taught: a course at many centres is one the student can find near home. */
  private skillsKinds(field: string, courses: SkillsCourse[]): SkillsKind[] {
    const kinds = new Map<string, SkillsKind>();
    for (const c of courses) {
      if (c.level > 4) continue; // DLKM comes after a DKM and is not a stop on the map
      const qualification = c.level === 4 ? 'dkm' : 'skm';
      const id = `${qualification}|${c.name}`;
      const known = kinds.get(id) ?? { qualification, name: c.name, levels: [], centres: 0, from: c.field === field ? null : c.field };
      kinds.set(id, { ...known, levels: [...known.levels, c.level].sort(), centres: Math.max(known.centres, c.centres) });
    }
    return [...kinds.values()].sort((a, b) => ownFirst(a, b) || b.centres - a.centres || a.name.localeCompare(b.name));
  }

  private targets(f: Assessed, streams: StreamOption[]): TargetPlan | null {
    if (this.unverified || !this.snapshot.grades.length) return null;
    const base = { index: this.index, field: f.data, checker: this.checker, keySubjects: [] as KeySubject[], numbers: null };
    const own = (p: ProgramSummary) => this.index.requirements(p.id);

    if (this.school) {
      const stream = streams.find((s) => s.kind === 'school');
      const programme = this.index.packages.filter((p) => p.id === stream?.programId);
      // Several SPM subjects rest on one Form 1–3 subject (Science): it is listed once, with the largest share.
      const basis = new Map<string, KeySubject>();
      for (const k of f.data.keySubjects) {
        const id = this.basisOf(k.subjectId);
        if (this.index.subjects.get(id)?.qualification !== 'school' || (basis.get(id)?.share ?? 0) >= k.share) continue;
        // No SPM grade is turned into a school grade: the goal is a C, KPM's own line for the packages, then a B.
        basis.set(id, { ...k, subjectId: id, usual: 'C', demanding: 'B' });
      }
      return planTargets({ ...base, mode: 'school', goal: 'degree', programmes: programme, requirementsOf: own, keySubjects: [...basis.values()] });
    }

    if (this.stage === 'spm' || this.stage === 'upper_secondary') {
      const mode = this.stage === 'spm' ? 'fixed' : 'spm';
      const through = f.routes.filter((r) => r.spm);
      if (through.length) {
        // A degree is open when its SPM conditions are met for matriculation/foundation or for STPM candidates.
        const door = (p: ProgramSummary) => [...this.index.spmDoor(p.id, 'matrikulasi'), ...this.index.spmDoor(p.id, 'stpm')];
        return planTargets({ ...base, mode, goal: 'degree', programmes: f.data.degrees, requirementsOf: door, keySubjects: f.data.keySubjects });
      }
      if (!f.data.diplomas.length) return null;
      return planTargets({ ...base, mode, goal: 'diploma', programmes: f.data.diplomas, requirementsOf: (p) => own(p).filter((r) => r.entryRoute === 'spm'), keySubjects: this.index.subjectsAsked(f.data.diplomas) });
    }

    if (this.snapshot.educationLevel === 'after_preu') {
      const route = ENTRY_ROUTE[this.stage]!;
      const numbers = this.index.numbers(f.data, route);
      const programmes = this.index.accepting(f.data, route);
      if (!programmes.length) return null;
      return planTargets({ ...base, mode: 'degree', goal: 'degree', programmes, requirementsOf: (p) => own(p).filter((r) => r.entryRoute === route), numbers });
    }
    // Certificate, SVM and SKM holders enter a diploma on their SPM, which is over.
    if (!f.data.diplomas.length || !f.routes.some((r) => r.key === 'diploma')) return null;
    return planTargets({ ...base, mode: 'fixed', goal: 'diploma', programmes: f.data.diplomas, requirementsOf: (p) => own(p).filter((r) => r.entryRoute === 'spm'), keySubjects: this.index.subjectsAsked(f.data.diplomas) });
  }

  private streams(f: Assessed): StreamOption[] {
    const standing = (p: ProgramSummary) => (this.snapshot.grades.length ? (this.checker.best(this.index.requirements(p.id).filter((r) => r.entryRoute === 'form3'))?.status ?? null) : null);
    const packages = this.index.packages
      .map((p): StreamOption => ({ programId: p.id, name: p.name, kind: 'school', standing: standing(p), opens: this.packageOpens(p, f.data) }))
      .sort((a, b) => (b.opens?.open ?? 0) - (a.opens?.open ?? 0) || a.name.localeCompare(b.name));
    // A college course is offered only where its field continues past the college (DVM entry), in the same broad field.
    const broad = new Set(f.data.degrees.flatMap((p) => p.fieldIds));
    const courses = f.routes.some((r) => r.key === 'dvm') && this.index.collegesPlaced
      ? f.data.colleges.map((p): StreamOption => ({ programId: p.id, name: p.name, kind: 'college', standing: standing(p), opens: null })).sort((a, b) => a.name.localeCompare(b.name))
      : f.routes.some((r) => r.key === 'dvm')
      ? this.index.collegeCourses
          .filter((p) => p.fieldIds.some((id) => broad.has(id)))
          .map((p) => ({ p, close: this.meaning.courses.get(p.id) ?? 0 }))
          .sort((a, b) => b.close - a.close || a.p.name.localeCompare(b.p.name))
          .slice(0, MAX_COURSES)
          .map(({ p }): StreamOption => ({ programId: p.id, name: p.name, kind: 'college', standing: standing(p), opens: null }))
      : [];
    return [...packages, ...courses];
  }

  /** Tries the package's subjects at full marks against the SPM conditions of the field's degrees: what it can open. */
  private packageOpens(p: ProgramSummary, data: FieldProgrammes): { open: number; total: number } | null {
    const known = PACKAGES.find((x) => x.name.test(p.name));
    if (!known) return null;
    const door = (d: ProgramSummary) => [...this.index.spmDoor(d.id, 'matrikulasi'), ...this.index.spmDoor(d.id, 'stpm')];
    let best = { open: 0, total: 0 };
    for (const electives of known.combinations) {
      const grades = [...CORE, ...electives].flatMap((name) => {
        const id = this.index.spmSubject(name);
        return id ? [{ subjectId: id, grade: 'A+', scale: 'spm' as const }] : [];
      });
      const reach = this.checker.with({ ...this.snapshot, gradeScale: 'spm', grades }).reach(data.degrees, door);
      if (reach.eligible >= best.open) best = { open: reach.eligible, total: reach.total };
    }
    return best;
  }

  private graph(f: Assessed, streams: StreamOption[]): RoadmapGraph {
    const g = new GraphBuilder();
    const now = g.node({ id: this.stage, type: 'CURRENT_STAGE', qualification: this.stage });
    const field = g.node({ id: `field:${f.key}`, type: 'COURSE_FIELD', field: f.key });
    const career = `career:${f.key}`;
    const works = (id: string, q: Qualification) => {
      if (!leadsToWork(q)) return;
      g.node({ id: career, type: 'CAREER', field: f.key });
      g.edge(id, career, 'LEADS_TO');
    };
    works(now, this.stage);
    for (const [i, route] of f.routes.entries()) {
      let before = now;
      for (const step of route.steps) {
        const type = step.qualification === 'degree' || step.qualification === 'diploma' ? 'PROGRAMME_TYPE' : ['upper_secondary', 'vocational_college'].includes(step.qualification) ? 'EDUCATION_LEVEL' : i === 0 ? 'QUALIFICATION' : 'ALTERNATIVE_PATHWAY';
        const id = g.node({ id: step.qualification, type, qualification: step.qualification });
        g.edge(before, id, 'PROGRESSES_TO');
        works(id, step.qualification);
        if (step.qualification === 'degree' || step.qualification === 'diploma') g.edge(field, id, 'REQUIRES');
        else g.edge(id, field, 'PREPARES_FOR');
        before = id;
      }
      const first = route.steps.find((s) => s.qualification === route.key)!.qualification;
      if (i > 0 && f.routes[0]!.key !== first) g.edge(first, f.routes[0]!.key, 'ALTERNATIVE_TO');
    }
    for (const s of streams.slice(0, 1)) {
      const id = g.node({ id: `stream:${s.programId}`, type: 'STREAM', field: f.key });
      g.edge(id, field, 'PREPARES_FOR');
    }
    if (this.stage === 'upper_secondary') {
      const id = g.node({ id: `target:${f.key}`, type: 'IMPROVEMENT_TARGET', field: f.key });
      g.edge(field, id, 'REQUIRES');
    }
    return g.build();
  }
}
