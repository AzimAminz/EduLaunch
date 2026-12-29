import { NO_FACTS, Program, type ProgramDetails } from './program.js';

const institutionId = '00000000-0000-4000-8000-000000000001';
const otherInstitution = '00000000-0000-4000-8000-000000000002';
const details: ProgramDetails = { institutionId, name: 'Diploma Sains Komputer', studyLevel: 'diploma', durationSemesters: 6, fieldIds: [] };
const draft = (by = 'admin-a') => Program.create('p1', details, by);
const published = () => Program.restore('p', { ...NO_FACTS, ...details, publishStatus: 'published', preparedBy: null, approvedBy: null, returnReason: null, pending: null });

describe('Program', () => {
  it('starts as a draft students cannot see', () => {
    const p = draft();
    expect(p.status).toBe('draft');
    expect(p.isVisibleToStudents).toBe(false);
  });

  it('checks the details', () => {
    expect(() => Program.create('p', { ...details, name: ' ab ' })).toThrow('3 to 160');
    expect(() => Program.create('p', { ...details, institutionId: null })).toThrow('institution');
    expect(() => Program.create('p', { ...details, durationSemesters: 0 })).toThrow('1 to 16');
    expect(Program.create('p', { ...details, name: '  Diploma Grafik  ' }).name).toBe('Diploma Grafik');
  });

  it('takes a choice after Form 3 with or without an institution (a Kolej Vokasional course, a school package)', () => {
    expect(Program.create('p', { ...details, studyLevel: 'form4_stream' }).toSnapshot().institutionId).toBe(institutionId);
    expect(Program.create('p', { ...details, studyLevel: 'form4_stream', institutionId: null }).toSnapshot().institutionId).toBeNull();
  });

  it('keeps the standard details in a clean form', () => {
    const p = Program.create('p', { ...details, programCode: ' uc6522001 ', internalCode: ' BELG ', necCode: '0712', studyMode: 'work_based', bumiputeraOnly: true });
    expect(p.toSnapshot()).toMatchObject({ programCode: 'UC6522001', internalCode: 'BELG', necCode: '0712', studyMode: 'work_based', bumiputeraOnly: true, hasInterview: false });
    // No fixed format yet: any code up to 30 characters is kept as written (upper case).
    expect(Program.create('p', { ...details, programCode: ' belg-01 ' }).toSnapshot().programCode).toBe('BELG-01');
    expect(() => Program.create('p', { ...details, programCode: 'X'.repeat(31) })).toThrow('at most 30');
    expect(() => Program.create('p', { ...details, necCode: '712' })).toThrow('four digits');
    expect(() => Program.create('p', { ...details, sourceUrl: 'prospektus.pdf' })).toThrow('web link');
  });

  describe('a new programme', () => {
    it('is published by the admin who prepared it, recorded as their approval', () => {
      const p = draft();
      expect(p.hasUnpublished).toBe(true);
      p.publish('admin-a');
      expect(p.isVisibleToStudents).toBe(true);
      expect(p.toSnapshot()).toMatchObject({ publishStatus: 'published', approvedBy: 'admin-a' });
      expect(p.hasUnpublished).toBe(false);
    });

    it('takes a draft left in review from before as a draft', () => {
      const p = Program.restore('p', { ...NO_FACTS, ...details, publishStatus: 'in_review', preparedBy: 'admin-a', approvedBy: null, returnReason: null, pending: null });
      p.edit('admin-a', { durationSemesters: 5 });
      p.publish('admin-a');
      expect(p.status).toBe('published');
    });

    it('keeps campuses and careers as clean lists', () => {
      const p = draft();
      p.edit('admin-a', { campuses: [' Kampus Induk ', '', 'kampus induk', 'Kampus Bandar'], careers: ['Jurutera', 'Jurutera'] });
      expect(p.toSnapshot()).toMatchObject({ campuses: ['Kampus Induk', 'Kampus Bandar'], careers: ['Jurutera'] });
    });

    it('can be unpublished, back to a draft that keeps a change being prepared', () => {
      const p = published();
      p.edit('admin-a', { name: 'Diploma Sains Komputer (Baharu)' });
      p.unpublish('admin-a');
      expect(p.toSnapshot()).toMatchObject({ publishStatus: 'draft', preparedBy: 'admin-a', approvedBy: null, pending: null, name: 'Diploma Sains Komputer (Baharu)' });
      expect(() => p.unpublish('admin-a')).toThrow(/Only a published/);
    });

    it('keeps an ePanduan career list of more than forty whole', () => {
      const p = draft();
      const careers = Array.from({ length: 58 }, (_, i) => `Kerjaya ${i + 1}`);
      p.edit('admin-a', { careers });
      expect(p.toSnapshot().careers).toHaveLength(58);
      expect(() => p.edit('admin-a', { careers: Array.from({ length: 101 }, (_, i) => `K${i}`) })).toThrow(/At most 100/);
    });

    it('can move to another institution or level until it is first published', () => {
      const p = draft();
      p.edit('admin-a', { institutionId: otherInstitution, studyLevel: 'degree', durationSemesters: 8 });
      expect(p.toSnapshot()).toMatchObject({ institutionId: otherInstitution, studyLevel: 'degree', durationSemesters: 8 });
    });

  });

  describe('a published programme', () => {
    it('keeps what students see until the change is published', () => {
      const p = published();
      p.edit('admin-c', { name: 'Diploma Sains Komputer (Rangkaian)', campuses: ['Kampus Induk'], institutionId: otherInstitution });
      expect(p.name).toBe('Diploma Sains Komputer');
      expect(p.pending).toMatchObject({ status: 'draft', preparedBy: 'admin-c' });
      // Institution and level stay as published.
      expect(p.pending!.details).toMatchObject({ name: 'Diploma Sains Komputer (Rangkaian)', campuses: ['Kampus Induk'], institutionId });
      p.publish('admin-c');
      expect(p.toSnapshot()).toMatchObject({ name: 'Diploma Sains Komputer (Rangkaian)', campuses: ['Kampus Induk'], publishStatus: 'published', pending: null, approvedBy: 'admin-c' });
    });

    it('builds one change from several edits, and can drop it', () => {
      const p = published();
      p.edit('admin-c', { campuses: ['Kampus Induk'] });
      p.edit('admin-d', { durationSemesters: 5 });
      expect(p.pending!.details).toMatchObject({ campuses: ['Kampus Induk'], durationSemesters: 5 });
      expect(p.pending!.preparedBy).toBe('admin-d');
      p.discardChanges();
      expect(p.pending).toBeNull();
      expect(p.toSnapshot().durationSemesters).toBe(6);
    });

    it('is archived and reopened as a draft; archiving drops an unsent change', () => {
      const p = published();
      p.edit('admin-c', { campuses: ['Kampus Induk'] });
      p.archive();
      expect(p.toSnapshot()).toMatchObject({ publishStatus: 'archived', pending: null });
      expect(() => p.edit('admin-c', { name: 'X programme' })).toThrow('Reopen');
      p.reopen('admin-c');
      expect(p.toSnapshot()).toMatchObject({ publishStatus: 'draft', preparedBy: 'admin-c' });
    });

    it('has nothing to publish without a change', () => {
      expect(() => published().publish('admin-c')).toThrow('nothing to publish');
    });
  });

  it('can be deleted as a draft or once archived, never while students see it', () => {
    expect(() => draft().assertDeletable()).not.toThrow();
    const p = published();
    expect(() => p.assertDeletable()).toThrow('Archive');
    p.archive();
    expect(() => p.assertDeletable()).not.toThrow();
  });
});
