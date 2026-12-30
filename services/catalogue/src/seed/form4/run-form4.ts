// Writes the choices after Form 3 (school packages and Kolej Vokasional courses) as drafts for an admin to publish.
// Safe on a database with real programmes. Run: pnpm form4:check (report only), then pnpm form4:load
import { readFile } from 'node:fs/promises';
import { createDatabase } from '@edulaunch/nest-kit';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { buildForm4Plan } from './build-plan.js';
import { KvSnapshot } from './kv-snapshot.js';
import { Form4Loader } from './loader.js';
import { KV_SNAPSHOT } from './sources.js';

const check = process.argv.includes('--check');
const snapshot = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));
const { db, close } = createDatabase(env.DATABASE_URL, schema);
try {
  const r = await new Form4Loader(db).run(buildForm4Plan(snapshot), { check });
  const show = (title: string, items: string[]) => {
    console.log(`${title}: ${items.length}`);
    for (const x of items.slice(0, 20)) console.log(`  - ${x}`);
    if (items.length > 20) console.log(`  … dan ${items.length - 20} lagi`);
  };
  console.log(`${check ? 'SEMAKAN SAHAJA, tiada apa disimpan' : 'Dimuatkan sebagai draf'} (sesi ${snapshot.session}, dikumpul ${snapshot.collectedAt.slice(0, 10)})`);
  show('Institusi baharu', r.newInstitutions);
  show('Program baharu', r.newProgrammes);
  show('Draf dikemas kini', r.updatedDrafts);
  show('Perubahan pada program yang sudah terbit (menunggu admin)', r.proposedChanges);
  show('Dibiarkan kerana admin sedang menyuntingnya', r.leftToAdmin);
  show('Tiada lagi dalam portal (semak dan arkibkan sendiri)', r.noLongerListed);
  if (r.withoutRequirement) console.log(`AMARAN: syarat kemasukan KV di portal telah berubah. ${r.withoutRequirement} program tidak diberi syarat; kemas kini kv-rules.ts dahulu.`);
} finally {
  await close();
}
