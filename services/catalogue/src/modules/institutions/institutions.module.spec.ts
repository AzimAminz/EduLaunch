import { InMemoryEventBus } from '@edulaunch/nest-kit';
import { Events } from '@edulaunch/contracts';
import { Institution } from './domain/institution.js';
import { InstitutionRepository } from './domain/institution.repository.js';
import { DeleteInstitution } from './institutions.module.js';

const utem = () => Institution.create('i1', { name: 'Universiti Teknikal Malaysia Melaka', shortName: 'UTeM', type: 'public_university', websiteUrl: null, state: 'Melaka' });

class FakeRepo extends InstitutionRepository {
  deleted: string[] = [];
  constructor(
    public institution: Institution | null,
  ) {
    super();
  }
  async findById() {
    return this.institution;
  }
  async save(i: Institution) {
    this.institution = i;
  }
  async deleteWithProgrammes(id: string) {
    this.deleted.push(id);
    return ['p1', 'p2'];
  }
  async addSource() {
    return 's1';
  }
  async removeSource() {
    return true;
  }
}

const run = (repo: FakeRepo, events = new InMemoryEventBus()) => ({ use: new DeleteInstitution(repo, events), events });

describe('Institution', () => {
  it('checks the details, including the state', () => {
    expect(() => Institution.create('x', { name: 'UT', shortName: null, type: 'public_university', websiteUrl: null })).toThrow('3 to 160');
    expect(() => Institution.create('x', { name: 'Universiti Contoh', shortName: null, type: 'public_university', websiteUrl: null, state: 'Bangkok' })).toThrow('Unknown state');
    expect(utem().toSnapshot().state).toBe('Melaka');
  });

  it('keeps its ePanduan code in capitals, and leaves it as it was when an edit does not give one', () => {
    const utem = Institution.create('i', { name: 'Universiti Teknikal Malaysia Melaka', shortName: 'UTeM', type: 'public_university', websiteUrl: null, epanduanCode: ' uc ' });
    expect(utem.toSnapshot().epanduanCode).toBe('UC');
    utem.update({ name: 'Universiti Teknikal Malaysia Melaka', shortName: 'UTeM', type: 'public_university', websiteUrl: null });
    expect(utem.toSnapshot().epanduanCode).toBe('UC');
    expect(() => Institution.create('i', { name: 'Universiti Contoh', shortName: null, type: 'public_university', websiteUrl: null, epanduanCode: 'UTEM' })).toThrow('two letters');
  });

  it('is confirmed by typing its short name, or its name when it has none', () => {
    expect(utem().confirmationText).toBe('UTeM');
    expect(() => utem().confirmDeletion('utm')).toThrow('Type UTeM');
    expect(() => utem().confirmDeletion(' utem ')).not.toThrow();
  });
});

describe('DeleteInstitution', () => {
  it('deletes it with everything under it once its name is typed', async () => {
    const repo = new FakeRepo(utem());
    const { use, events } = run(repo);
    await expect(use.execute({ id: 'i1', confirm: 'UTM' })).rejects.toThrow('Type UTeM');
    expect(repo.deleted).toEqual([]);
    await use.execute({ id: 'i1', confirm: 'UTeM' });
    expect(repo.deleted).toEqual(['i1']);
    expect(events.published.map((e) => [e.name, e.payload])).toEqual([[Events.InstitutionDeleted, { institutionId: 'i1', programIds: ['p1', 'p2'] }]]);
  });

  it('reports an unknown institution', async () => {
    await expect(run(new FakeRepo(null)).use.execute({ id: 'x', confirm: 'UTeM' })).rejects.toThrow(/not found/);
  });
});
