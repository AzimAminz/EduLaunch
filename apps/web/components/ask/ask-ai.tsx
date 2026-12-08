'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, useTransition } from 'react';
import { askQuestion, type AskResult, type AskSource } from '@/lib/ask/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';

type T = Dictionary['askAi'];
type Turn = { id: number; question: string; result: AskResult | null };

/** Turns kept on screen; nothing is stored, and a new page starts a new chat. */
const KEEP = 20;

const BUBBLE = 'max-w-[85%] rounded-[18px] px-3.5 py-2 text-[15px] leading-relaxed sm:max-w-[75%]';

/** "... [1] ..." with each citation as a small superscript link to its source under the answer. */
function Cited({ text, turn, order }: { text: string; turn: number; order: Map<number, number> }) {
  return (
    <>
      {text.split(/(\[\d{1,2}\])/).map((part, i) => {
        const m = /^\[(\d{1,2})\]$/.exec(part);
        const n = m ? order.get(Number(m[1])) : undefined;
        return n ? (
          <a key={i} href={`#sumber-${turn}-${n}`} className="ml-0.5 align-super text-[10px] font-semibold text-navy/70">
            {n}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </>
  );
}

function Sources({ sources, turn, locale, t }: { sources: AskSource[]; turn: number; locale: Locale; t: T }) {
  return (
    <ul className="mt-2 flex flex-col gap-1 border-t border-line pt-2" aria-label={t.sources}>
      {sources.map((s, i) => (
        <li key={s.n} id={`sumber-${turn}-${i + 1}`} className="flex min-w-0 items-baseline gap-1.5 text-[13px]">
          <span className="shrink-0 text-muted">{i + 1}.</span>
          {s.url.startsWith('/') ? (
            <Link href={`/${locale}${s.url}`} target="_blank" className="truncate text-navy underline decoration-line underline-offset-2">
              {s.title}
            </Link>
          ) : (
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate text-navy underline decoration-line underline-offset-2">
              {s.title}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Three dots while the answer is on its way. */
function Typing({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={`${BUBBLE} flex items-center gap-1 self-start rounded-bl-[6px] bg-white py-3.5`}>
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-2 rounded-full bg-muted/60 motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </div>
  );
}

function Reply({ turn, locale, t }: { turn: Turn; locale: Locale; t: T }) {
  const r = turn.result!;
  const text = r.status === 'answered' ? null : r.status === 'ungrounded' || r.status === 'no_sources' ? t.notFound : t.replies[r.status];
  return (
    <div className={`${BUBBLE} self-start rounded-bl-[6px] bg-white`}>
      {/* Sources are numbered 1, 2, 3 in the order shown, whatever their number in the search. */}
      <p className="whitespace-pre-line">
        {r.status === 'answered' ? <Cited text={r.answer} turn={turn.id} order={new Map(r.sources.map((s, i) => [s.n, i + 1]))} /> : text}
      </p>
      {'sources' in r && r.sources.length > 0 && <Sources sources={r.sources} turn={turn.id} locale={locale} t={t} />}
      {r.status === 'recommend' && (
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ['cadangan', t.links.recommendations],
              ['penilaian-minat', t.links.interest],
            ] as const
          ).map(([slug, label]) => (
            <Link key={slug} href={`/${locale}/${slug}`} className="rounded-full bg-navy px-3 py-1.5 text-sm font-semibold text-white hover:bg-navy/90">
              {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AskAi({ locale, t }: { locale: Locale; t: T }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const next = useRef(1);

  // Scroll the conversation, not the page, to the newest message.
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [turns]);

  // The box grows with the question, up to four lines.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [question]);

  const ask = (q: string) => {
    const text = q.trim();
    if (text.length < 3 || pending) return;
    const id = next.current++;
    const earlier = turns.map((x) => x.question);
    setTurns((all) => [...all.slice(-(KEEP - 1)), { id, question: text, result: null }]);
    setQuestion('');
    start(async () => {
      const result = await askQuestion(text, locale, earlier);
      setTurns((all) => all.map((x) => (x.id === id ? { ...x, result } : x)));
    });
  };

  return (
    <section className="flex h-[calc(100dvh-130px)] min-h-[460px] flex-col overflow-hidden rounded-[20px] border border-line bg-white lg:h-[calc(100dvh-84px)]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Image src="/landing/rimau-reading.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-full bg-blue object-contain" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold leading-tight">
            <span className="truncate">{t.name}</span>
            <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold text-navy">{t.beta}</span>
          </p>
          <p className="truncate text-xs text-muted">{pending ? t.typing : t.status}</p>
        </div>
        {turns.length > 0 && (
          <button type="button" onClick={() => setTurns([])} disabled={pending} className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-bg hover:text-navy disabled:opacity-50">
            {t.newChat}
          </button>
        )}
      </header>

      <div ref={list} aria-live="polite" className="flex flex-1 flex-col gap-2 overflow-y-auto overscroll-contain bg-bg px-3 py-4 sm:px-5">
        <div className={`${BUBBLE} self-start rounded-bl-[6px] bg-white`}>{t.welcome}</div>
        <p className="mx-auto my-1 max-w-[90%] rounded-[12px] bg-cream px-3 py-2 text-center text-[13px] text-navy">{t.betaNotice}</p>
        {turns.length === 0 && (
          <div className="mt-auto flex flex-wrap justify-end gap-2 pt-4">
            {t.examples.map((q) => (
              <button key={q} type="button" onClick={() => ask(q)} className="rounded-full border border-navy/20 bg-white px-3 py-1.5 text-left text-sm text-navy hover:border-navy">
                {q}
              </button>
            ))}
          </div>
        )}
        {turns.map((turn) => (
          <Fragment key={turn.id}>
            <p className={`${BUBBLE} mt-2 self-end whitespace-pre-line rounded-br-[6px] bg-navy text-white`}>{turn.question}</p>
            {turn.result ? <Reply turn={turn} locale={locale} t={t} /> : <Typing label={t.typing} />}
          </Fragment>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="border-t border-line bg-white px-3 pb-2 pt-3 sm:px-4"
      >
        <div className="flex items-end gap-2">
          <label htmlFor="soalan" className="sr-only">
            {t.label}
          </label>
          <textarea
            id="soalan"
            ref={input}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                ask(question);
              }
            }}
            rows={1}
            maxLength={400}
            placeholder={t.placeholder}
            className="max-h-[120px] min-h-11 min-w-0 flex-1 resize-none rounded-[22px] border border-line bg-bg px-4 py-2.5 text-[15px] leading-6 focus:border-navy focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            aria-label={t.ask}
            disabled={pending || question.trim().length < 3}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy text-white hover:bg-navy/90 disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2">
              <path d="M5 12h13M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-muted">{t.disclaimer}</p>
      </form>
    </section>
  );
}
