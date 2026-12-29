#!/usr/bin/env node
// Local development only: one test student per education route, with results and an interest test, made through the
// app's own API. None is a real person; every name starts with "[UJIAN]". Safe to run again: results are saved over.
//   node tools/scripts/seed-test-students.mjs
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const GATEWAY = process.env.GATEWAY_URL ?? 'http://localhost:4000';
const PASSWORD = process.env.TEST_STUDENT_PASSWORD ?? 'EduLaunch@2026';
const status = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const local = (url) => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);
if (!local(status.API_URL) || !local(GATEWAY)) {
  console.error('Refusing to create test accounts outside local development.');
  process.exit(1);
}
const service = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
const year = new Date().getFullYear();

const json = async (url, init = {}) => {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${new URL(url).pathname} ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
};
const subjects = await json(`${GATEWAY}/api/catalogue/subjects`);
const rows = (qualification, grades) =>
  Object.entries(grades).map(([name, g]) => {
    const subject = subjects.find((s) => s.qualification === qualification && s.name === name);
    if (!subject) throw new Error(`No ${qualification} subject called ${name}`);
    const [grade, masteryLevel] = Array.isArray(g) ? g : [g, undefined];
    return { subjectId: subject.id, grade, ...(masteryLevel ? { masteryLevel } : {}) };
  });

const school = (tp) =>
  rows('school', Object.fromEntries(['Bahasa Melayu', 'Bahasa Inggeris', 'Matematik', 'Sains', 'Sejarah', 'Geografi', 'Pendidikan Islam', 'Reka Bentuk dan Teknologi'].map((n, i) => [`${n} (sekolah)`, i % 3 === 0 ? ['A', tp] : ['B', tp - 1]])));
const SPM = rows('spm', { 'Bahasa Melayu': 'A', 'Bahasa Inggeris': 'B+', Matematik: 'A', 'Matematik Tambahan': 'B', Sejarah: 'A-', 'Pendidikan Islam': 'A', Fizik: 'B', Kimia: 'B+', 'Sains Komputer': 'A' });
const spm = (yearsAgo, more = {}) => ({ qualification: 'spm', kind: 'actual', examYear: year - yearsAgo, subjects: SPM, ...more });
const pre = (qualification, more) => ({ qualification, kind: 'actual', examYear: year, subjects: [], cgpa: 3.5, muetBand: 4, ...more });
const computing = { necCode: '0613', programmeName: 'Sains Komputer' };

const STUDENTS = [
  { key: 'tingkatan1', level: 'form1_3', formYear: 1, born: 13, records: [{ qualification: 'school', kind: 'school', examYear: year, formLevel: 1, subjects: school(4) }] },
  { key: 'tingkatan2', level: 'form1_3', formYear: 2, born: 14, records: [{ qualification: 'school', kind: 'school', examYear: year, formLevel: 2, subjects: school(5) }] },
  { key: 'tingkatan3', level: 'form1_3', formYear: 3, born: 15, records: [{ qualification: 'school', kind: 'school', examYear: year, formLevel: 3, subjects: school(5) }] },
  { key: 'tingkatan5', level: 'form4_5', formYear: 5, born: 17, records: [spm(0, { kind: 'target', formLevel: 5 })] },
  { key: 'spm', level: 'after_spm', born: 18, records: [spm(1)] },
  { key: 'sijil', level: 'after_certificate', higher: 'certificate', born: 20, records: [spm(3), pre('certificate', { muetBand: null, ...computing })] },
  { key: 'svm', level: 'after_certificate', higher: 'svm', born: 19, records: [spm(2), pre('svm', { muetBand: null, ...computing })] },
  { key: 'skm', level: 'after_certificate', higher: 'skm', born: 20, records: [spm(3), pre('skm', { cgpa: null, muetBand: null, qualificationLevel: 3, ...computing })] },
  { key: 'stpm', level: 'after_preu', higher: 'stpm', born: 20, records: [spm(3), pre('stpm', { subjects: rows('stpm', { 'Pengajian Am': 'A-', 'Matematik (T)': 'B+', 'Fizik (STPM)': 'B', 'Kimia (STPM)': 'B+' }) })] },
  { key: 'matrikulasi', level: 'after_preu', higher: 'matriculation', born: 19, records: [spm(2), pre('matriculation', { stream: 'science_1', subjects: rows('matriculation', { 'Matematik (Matrikulasi)': 'A-', 'Fizik (Matrikulasi)': 'B+', 'Kimia (Matrikulasi)': 'B+' }) })] },
  { key: 'asasi', level: 'after_preu', higher: 'foundation', born: 19, records: [spm(2), pre('foundation', { programmeName: 'Asasi Sains', subjects: rows('foundation', { 'Matematik (Asasi)': 'A-', 'Fizik (Asasi)': 'B+', 'Kimia (Asasi)': 'B+' }) })] },
  { key: 'alevel', level: 'after_preu', higher: 'a_level', born: 20, records: [spm(3), pre('a_level', { cgpa: null, subjects: rows('a_level', { 'Mathematics (A-Level)': 'A', 'Physics (A-Level)': 'B', 'Chemistry (A-Level)': 'B' }) })] },
  { key: 'diploma', level: 'after_preu', higher: 'diploma', born: 21, records: [spm(4), pre('diploma', computing)] },
  { key: 'dvm', level: 'after_preu', higher: 'dvm', born: 21, records: [spm(4), pre('dvm', computing)] },
  { key: 'dkm', level: 'after_preu', higher: 'dkm', born: 21, records: [spm(4), pre('dkm', { qualificationLevel: 4, ...computing })] },
];

const admin = { apikey: service, authorization: `Bearer ${service}`, 'content-type': 'application/json' };
let failed = 0;
for (const s of STUDENTS) {
  const email = `ujian.${s.key}@edulaunch.test`;
  try {
    const made = await fetch(`${status.API_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: admin,
      body: JSON.stringify({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: `[UJIAN] ${s.key}`, consented_at: new Date().toISOString(), locale: 'ms' } }),
    });
    if (!made.ok && made.status !== 422) throw new Error(`account: ${await made.text()}`);
    const { access_token } = await json(`${status.API_URL}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: status.ANON_KEY ?? status.PUBLISHABLE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
    const call = (method, path, body) => json(`${GATEWAY}/api/profile${path}`, { method, headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    await call('GET', '/me');
    await call('PATCH', '/me/education-level', { level: s.level, formYear: s.formYear ?? null, higherQualification: s.higher ?? null });
    await call('PATCH', '/me/details', { schoolName: 'Sekolah Ujian (bukan sebenar)', dateOfBirth: `${year - s.born}-01-15` });
    if (s.born < 18) await call('POST', '/me/parent-consent');
    for (const record of s.records) {
      const saved = await call('PUT', '/me/records/current', record);
      const id = saved.id ?? saved.record?.id;
      if (!(saved.isConfirmed ?? saved.record?.isConfirmed)) await call('POST', `/me/records/${id}/confirm`);
    }
    // Interests lean on Investigative and Conventional, so the computing programmes have something to match.
    const test = await call('GET', '/me/interest-test');
    // The app does not say which type a question measures; the Mini-IP lists them in the order R, I, A, S, E, C.
    const answer = [2, 4, 1, 1, 2, 3];
    const flat = test.result && new Set(Object.values(test.result.scores)).size === 1;
    if (!test.result || flat) {
      await call('PUT', '/me/interest-test/answers', { answers: test.questions.map((q, i) => ({ questionId: q.id, answer: answer[i % 6] })) });
      await call('POST', '/me/interest-test/submit');
    }
    console.log(`ready  ${email}`);
  } catch (err) {
    failed += 1;
    console.error(`FAILED ${email}: ${err.message}`);
  }
}
console.log(`${STUDENTS.length - failed} of ${STUDENTS.length} test students ready (password ${PASSWORD}, local only)`);
process.exit(failed ? 1 : 0);
