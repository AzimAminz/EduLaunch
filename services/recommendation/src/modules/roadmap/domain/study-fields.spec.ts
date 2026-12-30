import { describe, expect, it } from 'vitest';
import { FieldWork, IndustryFields, StudyFieldGroups, StudyFields, studyField, studyFieldOf } from '@edulaunch/contracts';

const of = (necCode: string | null, name: string) => studyFieldOf({ name, necCode });

describe('study fields', () => {
  it('have distinct keys and names in both languages, in known groups', () => {
    for (const get of [(f: (typeof StudyFields)[number]) => f.key, (f: (typeof StudyFields)[number]) => f.ms, (f: (typeof StudyFields)[number]) => f.en]) expect(new Set(StudyFields.map(get)).size).toBe(StudyFields.length);
    expect(StudyFields.every((f) => StudyFieldGroups.includes(f.group))).toBe(true);
    expect(studyField('nursing')?.ms).toBe('Kejururawatan');
    expect(studyField('nope')).toBeNull();
  });

  it('reads the name where the NEC code is too coarse', () => {
    expect(of('0610', 'Sarjana Muda Sains Komputer (Keselamatan Maklumat) dengan Kepujian')).toBe('cyber_networks');
    expect(of('0610', 'Sarjana Muda Sains Komputer (Kepintaran Buatan)')).toBe('data_ai');
    expect(of('0610', 'Sarjana Muda Sains Komputer dengan Kepujian')).toBe('computer_science');
    expect(of('0310', 'Sarjana Muda Animasi (Kepujian) Produksi Animasi 2D')).toBe('multimedia_animation');
    expect(of('0912', 'Diploma Kejururawatan')).toBe('nursing');
  });

  it('does not take an assistant course for the profession', () => {
    expect(of('0911', 'Diploma Pembantu Pembedahan Pergigian')).toBe('allied_health');
    expect(of('0911', 'Doktor Pergigian')).toBe('dentistry');
  });

  it('goes by the code otherwise, and leaves general programmes without a field', () => {
    expect(of('0716', 'Ijazah Sarjana Muda Kejuruteraan Awam')).toBe('civil_engineering');
    expect(of('0011', 'Asasi Sains')).toBeNull();
    expect(of(null, 'Sains Komputer')).toBeNull();
  });

  it('says what work each field covers, and names only real fields for an industry', () => {
    expect(Object.keys(FieldWork).sort()).toEqual(StudyFields.map((f) => f.key).sort());
    const named = Object.values(IndustryFields).flat();
    expect(named.filter((k) => !studyField(k))).toEqual([]);
    expect(Object.keys(IndustryFields).every((d) => /^\d{2}$/.test(d))).toBe(true);
  });
});
