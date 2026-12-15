/**
 * What a programme still lacks before students can use it: its NEC field (careers and salaries), its duration, and
 * a written requirement for every entry route. Shown as a short checklist while it is a draft; it never blocks
 * sending (the catalogue service has its own rules).
 */
export interface ReadinessInput {
  studyLevel: string;
  necCode: string | null;
  durationSemesters: number | null;
  entryRoutes: string[];
  requirements: Array<{ entryRoute: string; status: string }>;
}

export type ReadyKey = 'nec' | 'duration' | 'requirements';

export interface ReadyItem {
  key: ReadyKey;
  ok: boolean;
  /** Only for requirements: routes written, of the routes the programme takes. */
  done?: number;
  total?: number;
}

export function readiness(p: ReadinessInput): ReadyItem[] {
  const written = new Set(p.requirements.filter((r) => r.status !== 'archived').map((r) => r.entryRoute));
  const routes = new Set([...p.entryRoutes, ...written]);
  const items: ReadyItem[] = [
    { key: 'duration', ok: !!p.durationSemesters },
    { key: 'requirements', ok: written.size > 0 && written.size >= routes.size, done: written.size, total: Math.max(routes.size, 1) },
  ];
  // A Form 4 stream has no NEC field.
  return p.studyLevel === 'form4_stream' ? items : [{ key: 'nec', ok: !!p.necCode }, ...items];
}
