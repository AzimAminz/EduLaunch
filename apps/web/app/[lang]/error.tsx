'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect } from 'react';

// An error boundary is a client component and cannot load the dictionaries, so its few words live here in both
// languages. Nothing about the error itself is shown to the reader (it may hold internal details).
const TEXT = {
  ms: { title: 'Ada masalah semasa memuatkan halaman ini', body: 'Ia mungkin sementara. Cuba lagi, atau kembali ke laman utama.', retry: 'Cuba lagi', home: 'Laman utama' },
  en: { title: 'Something went wrong loading this page', body: 'It may be temporary. Try again, or go back to the home page.', retry: 'Try again', home: 'Home page' },
};

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const { lang } = useParams<{ lang?: string }>();
  const locale = lang === 'en' ? 'en' : 'ms';
  const t = TEXT[locale];
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section role="alert" className="mx-auto my-16 flex max-w-xl flex-col items-start gap-4 rounded-[22px] bg-white p-8 sm:p-10">
      <h1 className="text-[26px] font-bold leading-tight text-navy">{t.title}</h1>
      <p className="text-[15px] text-muted">{t.body}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => retry()} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90">
          {t.retry}
        </button>
        <Link href={`/${locale}`} className="inline-flex h-11 items-center rounded-[12px] border border-line bg-white px-5 text-sm font-semibold hover:bg-bg">
          {t.home}
        </Link>
      </div>
    </section>
  );
}
