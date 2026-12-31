import { SpmStreams, isSpmUniversal, spmMeritSubject, spmStream, type SpmResult, type SpmStream } from '@edulaunch/contracts';

export const SPM_STREAMS = Object.keys(SpmStreams) as SpmStream[];

const typesOf = (results: SpmResult[]) => results.map((r) => spmMeritSubject(r.subject)?.type).filter((t) => !!t);

/**
 * The stream the calculator starts on: the official one for these subjects. With no elective yet nothing points to a
 * stream, so it is the calculator's first one; the merit is the same in all.
 */
export function startingStream(results: SpmResult[]): SpmStream {
  return typesOf(results).some((t) => t !== 'ST') ? spmStream(results) : SPM_STREAMS[0]!;
}

/** Science or technical subjects are there, but not enough of them for a STEM stream: often one was left out. */
export function isShortOfStem(results: SpmResult[]): boolean {
  return spmStream(results) === 'humanities' && typesOf(results).some((t) => t === 'PA' || t === 'PB');
}

/** Whether a subject may fill the stream's package row in the official calculator. */
export function isPackageSubject(name: string, stream: SpmStream): boolean {
  const type = spmMeritSubject(name)?.type;
  return !!type && !isSpmUniversal(name) && (SpmStreams[stream].package as readonly string[]).includes(type);
}
