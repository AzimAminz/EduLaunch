/**
 * Eligibility golden set: runs the engine on hand-checked cases (eligibility-golden.json) against the requirements
 * students see now (published) and reports how often it agrees with the official text.
 *
 *   pnpm --filter @edulaunch/recommendation-service eval            (published requirements)
 *   EVAL_LATEST=1 pnpm --filter @edulaunch/recommendation-service eval   (newest version, drafts included)
 *
 * Reads the catalogue with the catalogue service's own role (services/catalogue/.env), SELECT only.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PublishedRequirement, RequirementRuleDto, StudentSnapshot } from '@edulaunch/contracts';
import { createDatabase } from '@edulaunch/nest-kit';
import { sql } from 'drizzle-orm';
import { EligibilityEngine } from '../src/modules/eligibility/domain/eligibility-engine.js';

type Scale = 'spm' | 'stpm' | 'matriculation';
interface GoldenCase {
  id: string;
  program: string;
  category: string;
  student: {
    level: StudentSnapshot['educationLevel'];
    hq?: StudentSnapshot['higherQualification'];
    cgpa?: number;
    muet?: number;
    spm?: Record<string, string>;
    stpm?: Record<string, string>;
    matriculation?: Record<string, string>;
  };
  expected: 'eligible' | 'not_eligible';
  rule: string;
}

const here = import.meta.dirname;
const latest = process.env.EVAL_LATEST === '1';
const golden = JSON.parse(readFileSync(join(here, 'eligibility-golden.json'), 'utf8')) as { cases: GoldenCase[] };

function catalogueUrl(): string {
  const env = readFileSync(join(here, '../../catalogue/.env'), 'utf8');
  const url = /^DATABASE_URL=(.+)$/m.exec(env)?.[1]?.trim();
  if (!url) throw new Error('DATABASE_URL missing in services/catalogue/.env (run pnpm env:setup)');
  return url;
}

const { db, close } = createDatabase(catalogueUrl(), {}, 1);
const rows = async <T>(query: ReturnType<typeof sql>) => (await db.execute(query)) as unknown as T[];

afterAll(() => close());

async function loadRequirement(code: string, category: string): Promise<{ requirement: PublishedRequirement; status: string; special: number } | null> {
  const statuses = latest ? ['published', 'draft', 'in_review', 'returned'] : ['published'];
  const [req] = await rows<{ id: string; program_id: string; entry_route: string; version_no: number; source_category: string; review_status: string }>(sql`
    select r.id, r.program_id, r.entry_route, r.version_no, r.source_category, r.review_status
    from catalogue.entry_requirement r join catalogue.program p on p.id = r.program_id
    where p.program_code = ${code} and r.source_category = ${category}
      and r.review_status::text in (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})
    order by r.version_no desc limit 1`);
  if (!req) return null;
  const conditions = await rows<{ id: string; or_group: number; condition_type: RequirementRuleDto['conditionType']; min_grade: string | null; min_value: string | null; official_text: string | null; part: string; section: string | null; min_count: number | null; position: number; subject_ids: string[] | null; nec_codes: string[] | null }>(sql`
    select c.id, c.or_group, c.condition_type, c.min_grade, c.min_value, c.official_text, c.part, c.section, c.min_count, c.position,
      (select array_agg(cs.subject_id::text order by cs.position) from catalogue.condition_subject cs where cs.condition_id = c.id) as subject_ids,
      (select array_agg(cn.nec_code order by cn.position) from catalogue.condition_nec cn where cn.condition_id = c.id) as nec_codes
    from catalogue.requirement_condition c where c.requirement_id = ${req.id}
    order by c.or_group, c.position, c.id`);
  // The same mapping as the catalogue's requirement repository (min_grade and key_subject name one subject).
  const one = new Set(['min_grade', 'key_subject']);
  const rules: RequirementRuleDto[] = conditions.map((c) => {
    const subjects = c.subject_ids ?? [];
    return {
      id: c.id,
      orGroup: c.or_group,
      conditionType: c.condition_type,
      subjectId: one.has(c.condition_type) ? (subjects[0] ?? null) : null,
      minGrade: c.min_grade,
      minValue: c.min_value === null ? null : Number(c.min_value),
      officialText: c.official_text,
      part: c.part === 'general' ? 'general' : 'special',
      section: c.section,
      subjectIds: one.has(c.condition_type) ? [] : subjects,
      minCount: c.min_count,
      necCodes: c.nec_codes ?? [],
      position: c.position,
    };
  });
  return {
    requirement: { requirementId: req.id, programId: req.program_id, entryRoute: req.entry_route, versionNo: req.version_no, sourceCategory: req.source_category, rules },
    status: req.review_status,
    special: rules.filter((r) => r.part === 'special').length,
  };
}

test(`eligibility golden set (${latest ? 'newest version, drafts included' : 'published'})`, async () => {
  const subjects = await rows<{ id: string; subject_name: string; qualification: string }>(sql`select id, subject_name, qualification from catalogue.subject`);
  const byName = new Map(subjects.map((s) => [`${s.qualification}:${s.subject_name}`, s.id]));
  const names = new Map(subjects.map((s) => [s.id, s.subject_name]));
  const engine = new EligibilityEngine();

  const results: Array<{ id: string; expected: string; actual: string; engine: string | null; agree: boolean; note: string; missing: string[] }> = [];
  for (const c of golden.cases) {
    const loaded = await loadRequirement(c.program, c.category);
    if (!loaded) {
      results.push({ id: c.id, expected: c.expected, actual: 'no_requirement', engine: null, agree: false, note: 'No requirement for this category', missing: [] });
      continue;
    }
    const grades = (['spm', 'stpm', 'matriculation'] as Scale[]).flatMap((scale) =>
      Object.entries(c.student[scale] ?? {}).map(([name, grade]) => {
        const subjectId = byName.get(`${scale}:${name}`);
        if (!subjectId) throw new Error(`${c.id}: unknown ${scale} subject "${name}"`);
        return { subjectId, grade, scale };
      }),
    );
    const snapshot: StudentSnapshot = {
      studentId: randomUUID(),
      educationLevel: c.student.level,
      isTargetBased: false,
      gradeScale: 'spm',
      grades,
      higherQualification: c.student.hq ?? null,
      cgpa: c.student.cgpa ?? null,
      muetBand: c.student.muet ?? null,
      riasec: null,
      priorStudy: null,
    };
    const r = engine.check(loaded.requirement, { snapshot, subjectNames: names });
    const actual = r.status === 'eligible' ? 'eligible' : 'not_eligible';
    const note = loaded.special === 0 ? `v${loaded.requirement.versionNo} (${loaded.status}) has no Syarat Khas lines` : `v${loaded.requirement.versionNo} (${loaded.status})`;
    results.push({ id: c.id, expected: c.expected, actual, engine: r.status, agree: actual === c.expected, note, missing: r.missing });
  }

  const agreed = results.filter((r) => r.agree).length;
  const count = (e: string, a: string) => results.filter((r) => r.expected === e && r.actual === a).length;
  const summary = {
    mode: latest ? 'latest' : 'published',
    ranAt: new Date().toISOString(),
    cases: results.length,
    agreed,
    accuracy: Math.round((agreed / results.length) * 1000) / 10,
    confusion: {
      eligibleAsEligible: count('eligible', 'eligible'),
      eligibleAsNot: count('eligible', 'not_eligible'),
      notAsEligible: count('not_eligible', 'eligible'),
      notAsNot: count('not_eligible', 'not_eligible'),
    },
  };

  console.log(`\nEligibility golden set — ${summary.mode}: ${agreed}/${results.length} agree (${summary.accuracy}%)`);
  console.log(`  eligible→eligible ${summary.confusion.eligibleAsEligible}, eligible→not ${summary.confusion.eligibleAsNot}, not→eligible ${summary.confusion.notAsEligible}, not→not ${summary.confusion.notAsNot}`);
  for (const r of results.filter((x) => !x.agree)) {
    console.log(`  ✗ ${r.id}: expected ${r.expected}, engine ${r.engine ?? r.actual} — ${r.note}${r.missing.length ? ` — missing: ${r.missing.join('; ')}` : ''}`);
  }

  mkdirSync(join(here, 'results'), { recursive: true });
  writeFileSync(join(here, 'results', `eligibility-${summary.mode}.json`), `${JSON.stringify({ ...summary, results }, null, 2)}\n`);
  expect(results.length).toBe(golden.cases.length);
}, 60_000);
