import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEC_FIELD_NAMES_MS } from './nec-fields-ms.js';
import { NEC_FIELDS, necFieldsSeed } from './nec-fields.js';

describe('NEC field names', () => {
  it('has a Malay name for every NEC code, and none for a code that does not exist', () => {
    expect(Object.keys(NEC_FIELD_NAMES_MS).sort()).toEqual(NEC_FIELDS.map(([code]) => code).sort());
    expect(necFieldsSeed.every((n) => n.nameMs)).toBe(true);
  });

  it('fills the same Malay names in the migration as in the seed', () => {
    const sql = readFileSync(new URL('../../drizzle/0021_nec_name_ms.sql', import.meta.url), 'utf8');
    for (const [code, name] of Object.entries(NEC_FIELD_NAMES_MS)) expect(sql).toContain(`('${code}', '${name}')`);
  });
});
