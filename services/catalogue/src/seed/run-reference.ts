// Loads the reference data the app needs (interest fields, NEC fields, subjects, activities), without the made-up "Contoh"
// institutions, programmes and requirements of the sample catalogue. Run: pnpm reference:load, then masco:load and form4:load
import { createDatabase } from '@edulaunch/nest-kit';
import { env } from '../config.js';
import * as schema from '../infrastructure/db/schema.js';
import { CatalogueSeeder } from './catalogue-seeder.js';
import { sampleCatalogue } from './sample-catalogue.js';

const { db, close } = createDatabase(env.DATABASE_URL, schema);
try {
  // Careers come from MASCO (masco:load), each with its official source, so the sample ones are left out too.
  const summary = await new CatalogueSeeder(db).run({ ...sampleCatalogue, institutions: [], programmes: [], requirements: [], pathways: [], careers: [], admissionStats: [] });
  console.log(`Reference data loaded: ${summary.fields} fields, ${summary.necFields} NEC fields, ${summary.subjects} subjects, ${summary.activities} activities`);
} finally {
  await close();
}
