// The same reading the service does by itself each July, written to the snapshot file that comes with the code.
// Writes a file only, never the database. Run: pnpm form4:collect
import { readFile, writeFile } from 'node:fs/promises';
import { collectKv } from './kv-collector.js';
import { KvSnapshot, changesReport } from './kv-snapshot.js';
import { KV_SNAPSHOT } from './sources.js';

const before = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));
const after = (await collectKv(before))!;
await writeFile(KV_SNAPSHOT, `${JSON.stringify(after, null, 1)}\n`);
console.log(changesReport(before, after));
console.log(`\nDisimpan: ${after.colleges.length} kolej, ${after.colleges.reduce((n, c) => n + c.courses.length, 0)} tawaran kursus. Semak perubahan fail dalam git, kemudian: pnpm form4:check`);
