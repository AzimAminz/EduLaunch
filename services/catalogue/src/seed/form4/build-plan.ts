import { AfterForm3Institutions } from '@edulaunch/contracts';
import { seedId } from '../seed-id.js';
import { courseName, fieldsOf, kindOf, nossCodes } from './kv-courses.js';
import { conditionsKnown, kvRules } from './kv-rules.js';
import type { KvSnapshot } from './kv-snapshot.js';
import type { Form4Plan, ProgrammePlan } from './plan.js';
import { schoolPackages } from './school-packages.js';
import { KV_CONDITIONS_URL, KV_COURSES_URL, KV_INFO_URL, PACKAGES_CHECKED, PACKAGES_URL } from './sources.js';

const institution = (shortName: 'KPM' | 'KV', websiteUrl: string) => ({ ...AfterForm3Institutions.find((i) => i.shortName === shortName)!, id: seedId(`institution:after-form3:${shortName}`), websiteUrl });
const SCHOOLS = institution('KPM', 'https://www.moe.gov.my/');
/** One institution; its colleges are the campuses of its programmes. */
const KV = institution('KV', KV_INFO_URL);

/** What KPM's portal says a finished course gives, by programme type (info_kv.cfm). */
const AWARDS = {
  sijil: 'Program Sijil. Kelayakan: Sijil Vokasional Malaysia (SVM) dan Sijil Kemahiran Malaysia (SKM) Tahap 3.',
  kemahiran: 'Program Kemahiran. Kelayakan: Sijil Kemahiran Malaysia (SKM), mengikut tahap yang ditawarkan.',
};

/** Two years: Form 4 and 5, or the first four semesters at a Kolej Vokasional. */
const SEMESTERS = 4;

/** Everything a student can choose after Form 3: the school packages, and the Kolej Vokasional courses of this session with the colleges that teach them. */
export function buildForm4Plan(kv: KvSnapshot): Form4Plan {
  const collectedAt = new Date(kv.collectedAt);
  const known = conditionsKnown(kv.conditions);

  const vocational = kv.courses.flatMap((course): ProgrammePlan[] => {
    const { code } = course;
    // "KV Kluang, Johor": the state after the comma is what the admin's state filter reads.
    const campuses = kv.colleges.filter((c) => c.courses.includes(code)).map((c) => `${c.name.replace('Kolej Vokasional', 'KV')}, ${c.state}`);
    if (!campuses.length) return [];
    const kind = kindOf(code);
    const noss = nossCodes(course.name);
    return [
      {
        id: seedId(`programme:kv:${code}`),
        institutionId: KV.id,
        label: `KV: ${courseName(course.name)}`,
        details: {
          name: courseName(course.name),
          studyLevel: 'form4_stream',
          durationSemesters: SEMESTERS,
          fieldIds: fieldsOf(code),
          internalCode: code,
          campuses: campuses.sort((a, b) => a.localeCompare(b, 'ms')),
          hasInterview: true,
          isStem: false,
          isTvet: true,
          note: [course.description, AWARDS[kind], noss.length ? `Kod NOSS: ${noss.join(', ')}.` : null].filter(Boolean).join('\n\n'),
          sourceUrl: KV_COURSES_URL,
        },
        requirement: known ? { sourceUrl: KV_CONDITIONS_URL, rules: kvRules(kind, kv.conditions) } : null,
        collectedAt,
      },
    ];
  });
  const school = schoolPackages.map(
    (p): ProgrammePlan => ({
      id: seedId(`programme:kpm:${p.key}`),
      institutionId: SCHOOLS.id,
      label: p.name,
      details: {
        name: p.name,
        studyLevel: 'form4_stream',
        durationSemesters: SEMESTERS,
        fieldIds: p.fields.map((f) => seedId(`field:${f}`)),
        hasInterview: false,
        isStem: p.isStem,
        isTvet: false,
        note: p.note,
        sourceUrl: PACKAGES_URL,
      },
      requirement: { sourceUrl: p.sourceUrl, rules: p.rules },
      collectedAt: PACKAGES_CHECKED,
    }),
  );
  return { institutions: [SCHOOLS, KV], programmes: [...school, ...vocational] };
}

export type AfterForm3Source = 'kv' | 'kpm';

/** The same plan for Kolej Vokasional or the KPM schools only. */
export function planFor(source: AfterForm3Source, kv: KvSnapshot): Form4Plan {
  const { id } = source === 'kv' ? KV : SCHOOLS;
  const plan = buildForm4Plan(kv);
  return { institutions: plan.institutions.filter((i) => i.id === id), programmes: plan.programmes.filter((p) => p.institutionId === id) };
}
