import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { InterestTest } from '@/components/interests/interest-test';
import { PickTypes } from '@/components/interests/pick-types';
import { Rimau } from '@/components/interests/pixel';
import { Confetti, RetakeButton } from '@/components/interests/result-parts';
import { InfoTip } from '@/components/ui/info-tip';
import { Pending } from '@/components/ui/pending';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getInterestTest, RIASEC, type InterestTest as Test, type RiasecType } from '@/lib/interests/api';
import { listNames, topTypes } from '@/lib/interests/top';
import { getAccessToken } from '@/lib/supabase/server';

/**
 * "Ujian minat" as a small pixel quest: the O*NET Mini Interest Profiler (30 activities, answered 0–4). The result
 * (the highest of the six Holland types, with every type that ties) is shown here and feeds recommendations. When all
 * six are the same, the student chooses instead. ?ulang=1 opens the test again, ?pilih=1 that choice.
 */
export default async function InterestPage({ searchParams }: PageProps<'/[lang]/penilaian-minat'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.interest;
  return (
    <div className="flex flex-col gap-[22px]">
      <h1 className="sr-only">{t.title}</h1>
      {/* The answers and result are request-time data. */}
      <Pending label={dict.academic.loading} variant="panels">
        <Interest lang={lang} dict={dict} searchParams={searchParams} />
      </Pending>
      <Source t={t} />
    </div>
  );
}

async function Interest({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: PageProps<'/[lang]/penilaian-minat'>['searchParams'] }) {
  const t = dict.interest;
  const [sp, token] = await Promise.all([searchParams, getAccessToken()]);
  if (!token) notFound();
  let test: Test;
  try {
    test = await getInterestTest(token);
  } catch {
    return (
      <p role="alert" className="rounded-[18px] border border-line bg-white p-6 text-sm">
        {dict.academic.loadError}
      </p>
    );
  }
  if (test.questions.length === 0) return <p className="rounded-[18px] bg-white p-6 text-sm">{t.unavailable}</p>;

  if (test.result && sp.ulang !== '1') return <Result lang={lang} t={t} result={test.result} fresh={sp.baru === '1'} choosing={sp.pilih === '1'} retaking={test.answeredSinceResult} total={test.questions.length} />;

  const questions = test.questions.map((q) => ({ id: q.id, text: lang === 'en' ? (q.textEn ?? q.text) : q.text }));
  return <InterestTest locale={lang} questions={questions} saved={test.answers} progress={test.progress} t={t.game} />;
}

function Result({ lang, t, result, fresh, choosing, retaking, total }: { lang: Locale; t: Dictionary['interest']; result: NonNullable<Test['result']>; fresh: boolean; choosing: boolean; retaking: number; total: number }) {
  const top = topTypes(result);
  // The first place in colour: only the clear types can hold it.
  const first = result.clear[0];
  const choose = result.flat && (choosing || top.length === 0);
  const ordered = [...RIASEC].sort((a, b) => result.scores[b] - result.scores[a] || RIASEC.indexOf(a) - RIASEC.indexOf(b));
  const takenOn = result.completedAt ? result.completedAt.toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const names = (types: RiasecType[]) => ({ types: listNames(types.map((x) => t.types[x].name), lang) });
  const headline = result.flat
    ? top.length
      ? format(t.result.picked, names(top))
      : t.result.flat
    : result.clear.length === 0
      ? format(t.result.tiedOnly, names(result.tied))
      : [format(t.result.headline, names(result.clear)), result.tied.length ? format(t.result.tied, names(result.tied)) : null].filter(Boolean).join(' ');
  return (
    <div className="flex flex-col gap-5">
      {retaking > 0 && (
        <div role="status" className="flex flex-col gap-3 rounded-[18px] bg-cream p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-semibold">{t.result.retakingTitle}</span> {format(t.result.retakingBody, { count: retaking, total })}
          </p>
          <Link href={`/${lang}/penilaian-minat?ulang=1`} className="inline-flex h-10 shrink-0 items-center self-start rounded-[10px] bg-navy px-4 text-sm font-semibold text-white hover:bg-navy/90 sm:self-center">
            {t.result.retakingAction} →
          </Link>
        </div>
      )}

      {/* The headline: "quest complete", the three-letter code and where the interests point. */}
      <section className="px-frame relative grid gap-6 overflow-hidden rounded-[8px] bg-[#13224a] p-5 text-white sm:p-7 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
        {fresh && <Confetti />}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className={fresh ? 'px-hop' : ''}>
              <Rimau height={72} />
            </div>
            <p className="text-[20px] font-bold uppercase text-yellow">{fresh ? t.result.questDone : t.result.label}</p>
          </div>
          {top.length > 0 && <div className="flex flex-wrap gap-2">
            {top.map((x, i) => (
              <span key={x} className={`quiz-hex px-btn grid size-16 place-items-center rounded-[4px] text-[36px] font-bold sm:size-20 sm:text-[44px] ${x === first ? 'bg-yellow text-navy' : 'bg-[#2f5bd3]'}`} style={{ animationDelay: `${i * 90}ms` }}>
                {x}
              </span>
            ))}
          </div>}
          <p className="text-[24px] font-semibold leading-snug sm:text-[28px]">{headline}</p>
          {takenOn && <p className="font-sans text-[14px] text-white/60">{format(t.result.completedOn, { date: takenOn })}</p>}
        </div>
        <Hexagon scores={result.scores} top={top} label={t.result.chartLabel} names={Object.fromEntries(RIASEC.map((x) => [x, t.types[x].name])) as Record<RiasecType, string>} />
      </section>

      {choose && <PickTypes locale={lang} t={t.pick} chosen={result.picks} />}

      {/* The top types: what each means behind an "i", the fields as chips (left out on a phone when the list is long). */}
      {!choose && <ol className={`grid gap-3 ${top.length === 4 || top.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
        {top.map((type) => (
          <li key={type} className="flex flex-col gap-3 rounded-[18px] bg-white p-5">
            <div className="flex items-center gap-3">
              <span className={`grid size-11 place-items-center rounded-[6px] text-[22px] font-bold ${type === first ? 'bg-yellow' : 'bg-blue'}`}>{type}</span>
              <div className="flex items-center gap-1.5">
                <p className="text-[17px] font-semibold leading-tight">{t.types[type].name}</p>
                <InfoTip text={t.types[type].body} />
              </div>
            </div>
            <ul className={`flex flex-wrap gap-1.5 ${top.length > 4 ? 'max-md:hidden' : ''}`}>
              {t.types[type].fields.map((f) => (
                <li key={f} className="rounded-full bg-bg px-2.5 py-1 text-[13px] font-medium">
                  {f}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>}

      {/* All six scores as pixel bars of 20 blocks. */}
      <section className="flex flex-col gap-3 rounded-[18px] bg-white p-5 sm:p-6">
        <h2 className="text-[17px] font-semibold">{t.result.allTitle}</h2>
        <ul className="flex flex-col gap-2.5">
          {ordered.map((type, row) => (
            <li key={type} className="grid grid-cols-[96px_minmax(0,1fr)_40px] items-center gap-3 text-sm sm:grid-cols-[150px_minmax(0,1fr)_48px]">
              <span className="truncate font-semibold">{t.types[type].name}</span>
              <span className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[2px]" aria-hidden>
                {Array.from({ length: 20 }, (_, i) => (
                  <span
                    key={i}
                    className={`content-in h-3 ${i < result.scores[type] ? (top.includes(type) ? 'bg-navy' : 'bg-[#a9b3c4]') : 'bg-bg'}`}
                    style={{ animationDelay: `${row * 60 + i * 12}ms` }}
                  />
                ))}
              </span>
              <span className="text-right text-[15px] font-semibold tabular-nums">{result.scores[type]}</span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-muted">{t.result.note}</p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/${lang}/teroka`} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/90">
          {t.result.explore} →
        </Link>
        {result.flat && !choose && (
          <Link href={`/${lang}/penilaian-minat?pilih=1`} className="inline-flex h-11 items-center rounded-[12px] border border-line bg-white px-5 text-sm font-semibold transition-colors hover:bg-bg">
            {t.pick.change}
          </Link>
        )}
        <RetakeButton locale={lang} t={t.result} takenOn={takenOn} />
      </div>
    </div>
  );
}

/** The six types on Holland's hexagon (R-I-A-S-E-C round the edge), the student's scores as a shape inside it. */
function Hexagon({ scores, top, names, label }: { scores: Record<RiasecType, number>; top: RiasecType[]; names: Record<RiasecType, string>; label: string }) {
  const c = 150;
  const r = 96;
  const point = (i: number, k: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    return [c + Math.cos(angle) * r * k, c + Math.sin(angle) * r * k] as const;
  };
  const ring = (k: number) => RIASEC.map((_, i) => point(i, k).join(',')).join(' ');
  const shape = RIASEC.map((x, i) => point(i, Math.max(0.04, scores[x] / 20)).join(',')).join(' ');
  return (
    <svg viewBox="0 0 300 300" role="img" aria-label={`${label}: ${RIASEC.map((x) => `${names[x]} ${scores[x]}`).join(', ')}`} className="mx-auto w-full max-w-[280px] font-sans">
      {[1, 0.66, 0.33].map((k) => (
        <polygon key={k} points={ring(k)} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" strokeDasharray="4 4" />
      ))}
      <polygon points={shape} fill="rgba(255,216,77,0.35)" stroke="#ffd84d" strokeWidth="3" strokeLinejoin="miter" className="quiz-hex" />
      {RIASEC.map((x, i) => {
        const [px, py] = point(i, 1.24);
        return (
          <g key={x}>
            <text x={px} y={py - 2} textAnchor="middle" fontSize="20" fontWeight="700" fill={top.includes(x) ? '#ffd84d' : 'rgba(255,255,255,0.75)'}>
              {x}
            </text>
            <text x={px} y={py + 16} textAnchor="middle" fontSize="13" fill="rgba(255,255,255,0.7)">
              {scores[x]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The credit the O*NET Tools Developer License asks for: one short line, the full statement on request. */
function Source({ t }: { t: Dictionary['interest'] }) {
  return (
    <details className="text-[12px] leading-relaxed text-muted">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">{t.sourceShort}</summary>
      <p className="pt-1">
        {t.source}{' '}
        <a href="https://www.onetcenter.org/license_toolsdev.html" target="_blank" rel="noreferrer" className="underline underline-offset-2">
          O*NET Tools Developer License
        </a>
        .
      </p>
    </details>
  );
}
