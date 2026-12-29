import { seedId } from '../seed-id.js';

/**
 * The EduLaunch interest fields of each Kolej Vokasional course, for recommendations. This is EduLaunch's own
 * classification, not KPM's. A course the portal adds later has none until a person places it here.
 */
const FIELDS: Record<string, string[]> = {
  '2005': ['business'],
  '2006': ['business'],
  '2008': ['engineering', 'technical'],
  '2009': ['engineering', 'technical'],
  '2014': ['business'],
  '2018': ['technical', 'engineering'],
  '2028': ['computing'],
  '2038': ['computing', 'technical'],
  '2039': ['design', 'computing'],
  '2040': ['design', 'computing'],
  '2045': ['technical', 'engineering'],
  '2049': ['design', 'technical'],
  '2057': ['technical', 'business'],
  '2058': ['technical', 'engineering'],
  '2059': ['pure-science', 'technical'],
  '2060': ['technical', 'business'],
  '2061': ['design', 'technical'],
  '2062': ['technical', 'engineering'],
  '2063': ['business'],
  '2064': ['technical', 'engineering'],
  '2065': ['design', 'technical'],
  '2066': ['education', 'social'],
  '2067': ['business', 'social'],
  '2069': ['design', 'technical'],
  '2070': ['technical', 'engineering'],
  '2073': ['technical', 'pure-science'],
  '2075': ['technical', 'pure-science'],
  '2076': ['technical', 'pure-science'],
  '2077': ['technical', 'pure-science'],
  '2078': ['technical', 'pure-science'],
  '2079': ['technical', 'pure-science'],
  '2081': ['business'],
  '2082': ['business'],
  '2087': ['technical', 'engineering'],
  '2088': ['technical', 'engineering'],
  '7009': ['technical', 'engineering'],
  '7028': ['technical', 'engineering'],
  '7069': ['design', 'technical'],
  '7071': ['technical', 'engineering'],
  '7080': ['technical', 'business'],
  '7081': ['technical', 'engineering'],
  '7084': ['technical', 'engineering'],
  '7086': ['technical', 'engineering'],
  '7090': ['technical', 'design'],
  '7103': ['design', 'technical'],
};
export const fieldsOf = (code: string) => (FIELDS[code] ?? []).map((key) => seedId(`field:${key}`));

/** 7xxx are the portal's Program Kemahiran, the rest Program Sijil. */
export const kindOf = (code: string) => (code.startsWith('7') ? ('kemahiran' as const) : ('sijil' as const));

/** National occupational skills standard codes inside a name: "(TP-300-2:2013)", "(G452-002-2:2018)". */
const NOSS = /\(([A-Z]{1,2}\d*-\d{3}-\d:\d{4})\)/g;
export const nossCodes = (name: string) => [...name.matchAll(NOSS)].map((m) => m[1]!);

const KEEP = new Set(['ERT', 'SLDN']);
const SMALL = new Set(['dan', 'di']);
/** "KOLEJ VOKASIONAL (ERT) AZIZAH" → "Kolej Vokasional (ERT) Azizah". */
export const titled = (upper: string) =>
  upper
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z]+)/g, (_, before: string, word: string) => before + (KEEP.has(word.toUpperCase()) ? word.toUpperCase() : SMALL.has(word) ? word : word[0]!.toUpperCase() + word.slice(1)));
export const courseName = (name: string) => titled(name.replace(NOSS, '')).replace(/\s+/g, ' ').replace(/\s+([)/])/g, '$1').replace(/\s*\/\s*/g, ' / ').trim();
