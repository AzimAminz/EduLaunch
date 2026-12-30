import { readFileSync } from 'node:fs';
import type { ProgramSummary, PublishedRequirement, StudentSnapshot, StudyLevel } from '@edulaunch/contracts';
import type { Riasec } from '../../recommendations/domain/scoring.js';
import { CatalogueIndex } from '../domain/catalogue-index.js';

/**
 * A small part of the real catalogue (57 programmes with their published conditions, December 2026), so the roadmap
 * is tested on requirements as official sources write them. Ids are numbers in the file to keep it readable.
 */
type Row = {
  programmes: Array<[number, string, StudyLevel, string | null, number[], string[], string[]]>;
  fields: Array<[number, string, Riasec]>;
  subjects: Array<[number, string, string]>;
  requirements: Array<[number, string, string | null, Array<[number, PublishedRequirement['rules'][number]['conditionType'], number | null, string | null, number | null, 0 | 1, string | null, number[], number | null]>]>;
};
const row = JSON.parse(readFileSync(new URL('./catalogue.json', import.meta.url), 'utf8')) as Row;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const testCatalogue = () =>
  new CatalogueIndex({
    programmes: row.programmes.map(([id, name, studyLevel, necCode, fieldIds, entryRoutes, campuses]): ProgramSummary => ({ id: uuid(id), institutionId: null, name, studyLevel, necCode, fieldIds: fieldIds.map(uuid), entryRoutes, campuses, durationSemesters: null, averageMerit: null })),
    requirements: row.requirements.map(([programId, entryRoute, sourceCategory, rules], n): PublishedRequirement => ({
      requirementId: uuid(900000 + n),
      programId: uuid(programId),
      entryRoute,
      versionNo: 1,
      sourceCategory,
      rules: rules.map(([orGroup, conditionType, subjectId, minGrade, minValue, special, section, subjectIds, minCount], i) => ({
        id: uuid(n * 1000 + i), orGroup, conditionType, subjectId: subjectId === null ? null : uuid(subjectId), minGrade, minValue, officialText: null,
        part: special ? 'special' : 'general', section, subjectIds: subjectIds.map(uuid), minCount, necCodes: [], position: i,
      })),
    })),
    subjects: row.subjects.map(([id, name, qualification]) => ({ id: uuid(id), name, nameEn: null, qualification })),
    fields: row.fields.map(([id, nameEn, riasecWeights]) => ({ id: uuid(id), nameEn, riasecWeights })),
    necFields: new Map(),
  });

const subjectId = (qualification: string, name: string) => {
  const wanted = { spm: name, school: `${name} (sekolah)`, stpm: `${name} (STPM)`, matriculation: `${name} (Matrikulasi)`, foundation: `${name} (Asasi)` }[qualification];
  const found = row.subjects.find(([, n, q]) => q === qualification && (n === wanted || n === name));
  if (!found) throw new Error(`No subject ${name} for ${qualification}`);
  return uuid(found[0]);
};
export const spm = (name: string) => subjectId('spm', name);
export const school = (name: string) => subjectId('school', name);

type Scale = NonNullable<StudentSnapshot['grades'][number]['scale']>;
export const grades = (scale: Scale, list: Record<string, string>): StudentSnapshot['grades'] => Object.entries(list).map(([name, grade]) => ({ subjectId: subjectId(scale, name), grade, scale }));

/** Interest profiles (RIASEC, 1–5) of the kinds of student the scenarios need. */
export const INTERESTS = {
  computing: { R: 3, I: 5, A: 2, S: 1, E: 2, C: 4 },
  health: { R: 2, I: 5, A: 1, S: 5, E: 1, C: 2 },
  handsOn: { R: 5, I: 3, A: 1, S: 1, E: 2, C: 3 },
  business: { R: 1, I: 2, A: 1, S: 3, E: 5, C: 5 },
  social: { R: 1, I: 2, A: 3, S: 5, E: 4, C: 2 },
} satisfies Record<string, Riasec>;

export const student = (over: Partial<StudentSnapshot>): StudentSnapshot => ({
  studentId: uuid(1), educationLevel: 'after_spm', isTargetBased: false, gradeScale: over.educationLevel === 'form1_3' ? 'school' : 'spm',
  grades: [], higherQualification: null, cgpa: null, muetBand: null, riasec: null, priorStudy: null, ...over,
});
