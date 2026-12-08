'use client';

import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, useTransition } from 'react';
import { askQuestion, type AskResult, type AskSource } from '@/lib/ask/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';

type T = Dictionary['askAi'];
type Turn = { id: number; question: string; result: AskResult | null };

/** Turns kept on screen; nothing is stored, and a new page starts a new chat. */
const KEEP = 20;

/** Splits "... [1] ..." so each citation becomes a small link to its source under the answer. */
function Cited({ text, turn }: { text: string; turn: number }) {
  return (
    <>
      {text.split(/(\[\d{1,2}\])/).map((part, i) => {
        const m = /^\[(\d{1,2})\]$/.exec(part);
        return m ? (
          <a key={i} href={`#sumber-${turn}-${m[1]}`} className="ml-0.5 align-super text-[11px] font-semibold text-navy underline">
            {m[1]}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </>
  );
}

function Sources({ sources, turn, locale, t }: { sources: AskSource[]; turn: number; locale: Locale; t: T }) {
  const kind = { programme: t.kindProgramme, institution: t.kindInstitution, career: t.kindCareer };
  return (
    <ol className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
      {sources.map((s) => (
        <li key={s.n} id={`sumber-${turn}-${s.n}`} className="flex gap-2 text-sm">
          <span className="w-5 shrink-0 font-semibold text-muted">{s.n}.</span>
          <span className="flex min-w-0 flex-col">
            {s.url.startsWith('/') ? (
              <Link href={`/${locale}${s.url}`} target="_blank" className="font-semibold underline">
                {s.title}
              </Link>
            ) : (
              <span className="font-semibold">{s.title}</span>
            )}
            <span className="text-xs text-muted">
              {kind[s.kind]}
              {s.officialUrl && (
                <>
                  {' · '}
                  <a href={s.officialUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {t.official}
                  </a>
                </>
              )}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The assistant's side of one turn. Everything except a checked answer is a fixed message from the dictionary. */
function Reply({ turn, locale, t }: { turn: Turn; locale: Locale; t: T }) {
  const r = turn.result;
  if (!r) return <p className="text-sm text-muted">{t.thinking}</p>;
  if (r.status === 'answered') {
    return (
      <>
        <p className="whitespace-pre-line text-[15px] leading-relaxed">
          <Cited text={r.answer} turn={turn.id} />
        </p>
        <Sources sources={r.sources} turn={turn.id} locale={locale} t={t} />
      </>
    );
  }
  const text = r.status === 'ungrounded' || r.status === 'no_sources' ? t.notFound : t.replies[r.status];
  return (
    <>
      <p className="whitespace-pre-line text-[15px] leading-relaxed">{text}</p>
      {'sources' in r && r.sources.length > 0 && <Sources sources={r.sources} turn={turn.id} locale={locale} t={t} />}
    </>
  );
}

export function AskAi({ locale, t }: { locale: Locale; t: T }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  const next = useRef(1);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [turns]);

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
    <div className="flex flex-col rounded-[18px] border border-line bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="text-sm font-semibold">{t.chatTitle}</p>
        {turns.length > 0 && (
          <button type="button" onClick={() => setTurns([])} disabled={pending} className="text-sm text-muted underline hover:text-navy disabled:opacity-50">
            {t.newChat}
          </button>
        )}
      </div>

      <div aria-live="polite" className="flex max-h-[60vh] min-h-[280px] flex-col gap-4 overflow-y-auto px-5 py-4">
        <div className="max-w-[85%] self-start rounded-[16px] rounded-tl-[4px] bg-bg px-4 py-3 text-[15px]">{t.welcome}</div>
        {turns.length === 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-muted">{t.tryThese}</p>
            <div className="flex flex-wrap gap-2">
              {t.examples.map((q) => (
                <button key={q} type="button" onClick={() => ask(q)} className="rounded-full border border-line px-3 py-1.5 text-left text-sm hover:border-navy">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn) => (
          <Fragment key={turn.id}>
            <p className="max-w-[85%] self-end whitespace-pre-line rounded-[16px] rounded-tr-[4px] bg-navy px-4 py-3 text-[15px] text-white">{turn.question}</p>
            <div className="max-w-[90%] self-start rounded-[16px] rounded-tl-[4px] bg-bg px-4 py-3">
              <Reply turn={turn} locale={locale} t={t} />
            </div>
          </Fragment>
        ))}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex flex-col gap-2 border-t border-line p-4"
      >
        <label htmlFor="soalan" className="sr-only">
          {t.label}
        </label>
        <div className="flex gap-2">
          <textarea
            id="soalan"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                ask(question);
              }
            }}
            rows={1}
            maxLength={400}
            placeholder={t.placeholder}
            className="min-h-12 min-w-0 flex-1 resize-none rounded-[12px] border border-line px-4 py-3 text-[15px]"
          />
          <button type="submit" disabled={pending || question.trim().length < 3} className="h-12 shrink-0 rounded-[12px] bg-navy px-5 font-semibold text-white hover:bg-navy/90 disabled:opacity-50">
            {pending ? t.asking : t.ask}
          </button>
        </div>
        <p className="text-xs text-muted">{t.disclaimer}</p>
      </form>
    </div>
  );
}
