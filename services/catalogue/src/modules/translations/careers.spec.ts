import { translateCareer } from './careers.js';

describe('translateCareer', () => {
  it.each([
    ['Eksekutif komunikasi', 'Communication Executive'],
    ['Eksekutif pengurusan', 'Management Executive'],
    ['Jurutera reka bentuk produk', 'Product Design Engineer'],
    ['Jurutera kawalan dan instrumentasi', 'Control and Instrumentation Engineer'],
    ['Jurutera pembuatan/pengeluaran', 'Manufacturing/Production Engineer'],
    ['Pengurus / Eksekutif', 'Manager / Executive'],
    ['Pensyarah (awam dan swasta)', 'Lecturer (public and private)'],
    ['Ahli Farmasi di industri farmaseutikal', 'Pharmacist in the pharmaceutical industry'],
    ['Penyelidik dan usahawan', 'Researcher and Entrepreneur'],
    ['Pemasaran', 'Marketing'],
    ['Pentadbir/pengurus sistem', 'Systems Administrator/Manager'],
    ['Penasihat dan penganalisis pasaran saham', 'Stock Market Adviser and Analyst'],
    ['Penolong jurutera rekabentuk dan penyelidikan', 'Assistant Design and Research Engineer'],
    ['Penyunting / Editor', 'Editor'],
    ['Guru Kimia', 'Chemistry Teacher'],
    ['Organisasi bukan kerajaan (NGO)', 'Non-Governmental Organisation (NGO)'],
  ])('%s', (ms, en) => expect(translateCareer(ms)).toBe(en));

  it.each(['Pereka Muka Taip', 'Mobile application developer', 'Mekanikal', 'Bebas (pengacara'])('leaves "%s" to the model', (x) => expect(translateCareer(x)).toBeNull());
});
