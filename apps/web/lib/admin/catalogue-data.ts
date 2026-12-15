import 'server-only';
import * as api from './api';
import { completeness } from './completeness';

/** An institution's catalogue data, slot by slot (see completeness). */
export async function loadCatalogueData(token: string, institutionId: string) {
  const [programmes, versions] = await Promise.all([api.listInstitutionProgrammes(token, institutionId), api.listInstitutionRequirements(token, institutionId)]);
  const codes = programmes.flatMap((p) => (p.programCode ? [p.programCode] : []));
  const chunks = Array.from({ length: Math.ceil(codes.length / 200) }, (_, i) => codes.slice(i * 200, i * 200 + 200));
  const [found, special] = await Promise.all([
    Promise.all(chunks.map((c) => api.listFoundProgrammes(token, c))).then((x) => x.flat()),
    Promise.all(chunks.map((c) => api.listSpecialRequirements(token, c))).then((x) => x.flat()),
  ]);
  return completeness(programmes, found, special, versions);
}
