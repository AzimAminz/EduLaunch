'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { chooseInterests } from '@/lib/interests/actions';
import type { RiasecType } from '@/lib/interests/api';

const TYPES: RiasecType[] = ['R', 'I', 'A', 'S', 'E', 'C'];
const MAX = 3;

/** When all six scores are the same: six kinds of work, and the student chooses up to three. Skipping is fine. */
export function PickTypes({ locale, t, chosen }: { locale: Locale; t: Dictionary['interest']['pick']; chosen: RiasecType[] }) {
  const router = useRouter();
  const [picks, setPicks] = useState(chosen);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const toggle = (type: RiasecType) => setPicks((now) => (now.includes(type) ? now.filter((x) => x !== type) : [...now, type]));
  const save = () =>
    start(async () => {
      setFailed(false);
      const done = await chooseInterests(locale, picks);
      if (done.ok) router.replace(`/${locale}/penilaian-minat`);
      else setFailed(true);
    });
  return (
    <section aria-labelledby="pick-title" className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
      <h2 id="pick-title" className="text-[17px] font-semibold">
        {t.title}
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {TYPES.map((type) => {
          const on = picks.includes(type);
          return (
            <li key={type}>
              <button
                type="button"
                aria-pressed={on}
                disabled={pending || (!on && picks.length >= MAX)}
                onClick={() => toggle(type)}
                className={`flex h-full min-h-16 w-full items-center rounded-[12px] border-2 px-4 py-3 text-left text-[15px] font-semibold leading-snug transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? 'border-navy bg-blue' : 'border-line hover:bg-bg'}`}
              >
                {t.cards[type]}
              </button>
            </li>
          );
        })}
      </ul>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-bad">
          {t.failed}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={pending || picks.length === 0} className="h-11 rounded-[12px] bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/90 disabled:opacity-50">
          {pending ? t.saving : t.save}
        </button>
        <Link href={chosen.length ? `/${locale}/penilaian-minat` : `/${locale}/cadangan`} className="inline-flex h-11 items-center px-2 text-sm font-semibold text-muted hover:text-navy">
          {chosen.length ? t.cancel : t.skip}
        </Link>
      </div>
    </section>
  );
}
