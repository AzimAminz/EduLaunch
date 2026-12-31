import { SpmStreams, isSpmUniversal, spmMerit, spmMeritSubject, suggestSpmStream, type SpmResult, type SpmStream } from '@edulaunch/contracts';

export const SPM_STREAMS = Object.keys(SpmStreams) as SpmStream[];

/**
 * The stream that gives these SPM results the best merit (ties go to the stream the subjects suggest). With only the
 * universal subjects nothing points to a stream yet, so it is the calculator's first one; the merit is the same in all.
 */
export function bestStream(results: SpmResult[]): SpmStream {
  if (!results.some((r) => !isSpmUniversal(r.subject))) return SPM_STREAMS[0]!;
  return SPM_STREAMS.reduce((best, s) => (spmMerit(results, s, 0).merit > spmMerit(results, best, 0).merit ? s : best), suggestSpmStream(results));
}

/** Whether a subject may fill the stream's package row in the official calculator. */
export function isPackageSubject(name: string, stream: SpmStream): boolean {
  const type = spmMeritSubject(name)?.type;
  return !!type && !isSpmUniversal(name) && (SpmStreams[stream].package as readonly string[]).includes(type);
}
