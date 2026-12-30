/** The official pages the choices after Form 3 are taken from. */
const SPSKT4 = 'https://spskt4.moe.gov.my/spat4_mohon';
export const KV_COURSES_URL = `${SPSKT4}/lokasi_kv.cfm`;
export const KV_INFO_URL = `${SPSKT4}/info_kv.cfm`;
export const KV_CONDITIONS_URL = `${SPSKT4}/syarat_kv.cfm`;
/** SPI Bil. 6/2019: the subjects of the upper-secondary packages. */
export const PACKAGES_URL =
  'https://www.moe.gov.my/storage/files/shares/pekeliling_dan_garis_panduan/SPI%20Bil%206%20Tahun%202019%20Pelaksanaan%20KSSM%20Menengah%20Atas%20dan%20Pakej%20Mata%20Pelajaran%20Tahun%202020.pdf';
/** Surat Siaran Bil. 1/2021: how pupils are chosen for the STEM packages (KPM's letter, kept by eCentral). */
export const STEM_CRITERIA_URL = 'https://ecentral.my/wp-content/uploads/2025/07/Surat-KPM-STEM.pdf';

/** When the two documents above were last read; move it when school-packages.ts is changed to follow a newer circular. */
export const PACKAGES_CHECKED = new Date('2026-12-29T00:00:00Z');

export const KV_SNAPSHOT = new URL('../../../src/seed/data/form4-kv.json', import.meta.url);
