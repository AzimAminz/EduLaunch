import { readFile } from 'node:fs/promises';
import { collectKv, type ReadPage } from './kv-collector.js';
import { KvSnapshot } from './kv-snapshot.js';
import { KV_SNAPSHOT } from './sources.js';

const before = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));
const conditions = (year: number) => `<p>${before.conditions.replace(/Tingkatan 3 pada tahun 20\d\d/g, `Tingkatan 3 pada tahun ${year}`)}</p>Sistem Permohonan Kemasukan`;
const kluang = before.colleges.find((c) => c.name.includes('Kluang'))!;

/** The portal with one course in one state, as its pages are built. */
const portal = (year: number, colleges = [kluang.portalNames[0]!, 'KOLEJ VOKASIONAL CONTOH BAHARU']): ReadPage => async (url, body) => {
  if (url.includes('syarat_kv')) return conditions(year);
  if (url.includes('ajax_negeri')) return '<option value="01">JOHOR</option>';
  if (!body) return '<select name="aliran"><option value="2008">TEKNOLOGI ELEKTRIK</option></select>';
  return colleges.map((name, i) => `<tr> <td width="54">${i + 1}</td><td>JOHOR</td><td>${name}</td><td>Alamat</td></tr>`).join('');
};

describe('collectKv', () => {
  it('reads a new session, keeping the key and website of a college it knows', async () => {
    let pages = 0;
    const after = (await collectKv(before, { read: portal(2027), newerThan: '2027', onPage: (n) => (pages = n) }))!;
    expect(after.session).toBe('2028');
    expect(after.colleges.map((c) => [c.key, c.courses])).toEqual(expect.arrayContaining([[kluang.key, ['2008']], ['kv-contoh-baharu', ['2008']]]));
    expect(after.colleges.find((c) => c.key === kluang.key)!.website).toBe(kluang.website);
    expect(pages).toBe(4);
  });

  it('stops after one page while the portal still shows the session we have', async () => {
    const read = vi.fn(portal(2026));
    expect(await collectKv(before, { read, newerThan: '2027' })).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('gives nothing when a page has no college, or the conditions page changed shape', async () => {
    await expect(collectKv(before, { read: portal(2027, []) })).rejects.toThrow('Tiada kolej dibaca');
    await expect(collectKv(before, { read: async () => '<html>Penyelenggaraan</html>' })).rejects.toThrow('tidak seperti dijangka');
  });
});
