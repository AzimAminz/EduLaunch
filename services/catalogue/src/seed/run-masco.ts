// Loads the MASCO 2020 snapshot (official reference data, so also in production). Run: pnpm masco:load
import { readFile } from 'node:fs/promises';
import { createDatabase } from '@edulaunch/nest-kit';
import { env } from '../config.js';
import * as schema from '../infrastructure/db/schema.js';
import { MascoLoader } from './masco-loader.js';

export const MASCO_SNAPSHOT = new URL('../../src/seed/data/masco-2020.json', import.meta.url);

const { db, close } = createDatabase(env.DATABASE_URL, schema);
try {
  const summary = await new MascoLoader(db).run(JSON.parse(await readFile(MASCO_SNAPSHOT, 'utf8')));
  console.log(`MASCO loaded: ${summary.unitGroups} unit groups, ${summary.occupations} occupations, ${summary.necLinks} NEC links`);
} finally {
  await close();
}
