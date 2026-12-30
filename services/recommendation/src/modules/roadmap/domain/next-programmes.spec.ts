import { describe, expect, it } from 'vitest';
import type { ProgramSummary, PublishedRequirement } from '@edulaunch/contracts';
import { CatalogueIndex } from './catalogue-index.js';
import { nextProgrammes } from './next-programmes.js';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const programme = (n: number, name: string, studyLevel: ProgramSummary['studyLevel'], necCode = '0713'): ProgramSummary => ({ id: id(n), institutionId: null, name, studyLevel, necCode, fieldIds: [], entryRoutes: [], campuses: [], durationSemesters: null, averageMerit: null });
const accepts = (n: number, entryRoute: string, sourceCategory: string | null = null): PublishedRequirement => ({ requirementId: id(n * 100 + entryRoute.length), programId: id(n), entryRoute, versionNo: 1, sourceCategory, rules: [] });
const index = new CatalogueIndex({
  programmes: [
    programme(1, 'Diploma Kejuruteraan Elektrik (Kuasa)', 'diploma'),
    programme(2, 'Sarjana Muda Kejuruteraan Elektrik (Kuasa) dengan Kepujian', 'degree'),
    programme(3, 'Sarjana Muda Kejuruteraan Elektronik', 'degree'),
    programme(4, 'Sarjana Muda Teknologi Automasi', 'degree'),
    programme(5, 'Asasi Sains', 'foundation', '0011'),
  ],
  requirements: [accepts(2, 'diploma'), accepts(3, 'diploma'), accepts(3, 'stpm', 'stpm:S'), accepts(4, 'dvm'), accepts(4, 'stpm', 'stpm:A')],
  subjects: [], fields: [], necFields: new Map(),
});
const field = index.fieldsOfStudy.get('electrical_electronic')!;
const next = (qualification: Parameters<typeof nextProgrammes>[2]['qualification'], name: string | null, meaning = new Map<string, number>()) => nextProgrammes(index, field, { qualification, name }, 'degree', meaning);

describe('nextProgrammes', () => {
  it('puts the degree closest to the diploma first, and sets apart those that take no diploma', () => {
    const r = next('diploma', 'Diploma Kejuruteraan Elektrik (Kuasa)');
    expect(r.close[0]).toBe('Sarjana Muda Kejuruteraan Elektrik (Kuasa)');
    expect(r.refused).toEqual(['Sarjana Muda Teknologi Automasi']);
  });

  it('reads which stream a degree takes from its published conditions', () => {
    expect(next('stpm', 'stpm_science')).toEqual({ close: [], refused: ['Sarjana Muda Kejuruteraan Elektrik (Kuasa)', 'Sarjana Muda Teknologi Automasi'] });
  });

  it('calls nothing close after a general foundation, and refuses nobody where nothing is published', () => {
    expect(next('foundation', 'Asasi Sains', new Map([['Sarjana Muda Kejuruteraan Elektronik', 1]]))).toEqual({ close: [], refused: [] });
  });

  it('does not call a degree close for sharing only the word "sains"', () => {
    const other = new CatalogueIndex({ programmes: [programme(6, 'Sarjana Muda Sains Pentadbiran', 'degree', '0413'), programme(7, 'Sarjana Muda Pengurusan', 'degree', '0413')], requirements: [], subjects: [], fields: [], necFields: new Map() });
    const business = [...other.fieldsOfStudy.values()][0]!;
    expect(nextProgrammes(other, business, { qualification: 'diploma', name: 'Sains Komputer' }, 'degree', new Map([['Sarjana Muda Sains Pentadbiran', 1]])).close).toEqual([]);
  });

  it('only sets apart when the student is not sure yet', () => {
    expect(next('dvm', null)).toEqual({ close: [], refused: ['Sarjana Muda Kejuruteraan Elektrik (Kuasa)', 'Sarjana Muda Kejuruteraan Elektronik'] });
  });
});
