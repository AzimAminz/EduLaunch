// Writes only the exploration activities (title, summary, steps). Safe on a database with real programmes. Run: pnpm activities:load
import { createDatabase } from '@edulaunch/nest-kit';
import { env } from '../config.js';
import * as schema from '../infrastructure/db/schema.js';
import { activityRow } from './catalogue-seeder.js';
import { sampleCatalogue } from './sample-catalogue.js';
import { seedId } from './seed-id.js';

const { db, close } = createDatabase(env.DATABASE_URL, schema);
try {
  for (const a of sampleCatalogue.activities) {
    const row = activityRow(a, seedId(`field:${a.fieldKey}`));
    await db.insert(schema.activities).values({ id: seedId(`activity:${a.key}`), ...row }).onConflictDoUpdate({ target: schema.activities.id, set: row });
  }
  console.log(`Activities loaded: ${sampleCatalogue.activities.length}`);
} finally {
  await close();
}
