import Image from 'next/image';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { AskAi } from '@/components/ask/ask-ai';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale } from '@/lib/i18n/locale';

/** Ask AI (Figma W / Tanya dengan sumber): questions about programmes and careers, answered from approved data with sources. */
export default async function AskAiPage() {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).askAi;
  return (
    <>
      <header className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-wide text-muted">{t.eyebrow}</p>
        <h1 className="text-[32px] font-bold leading-tight lg:text-[44px]">{t.title}</h1>
        <p className="text-[15px] text-muted">{t.intro}</p>
      </header>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AskAi locale={lang} t={t} />
        <aside className="hidden flex-col gap-3 rounded-[18px] bg-blue p-6 lg:flex">
          <Image src="/landing/rimau-reading.png" alt="" width={220} height={220} className="mx-auto size-[220px] object-contain" />
          <h2 className="text-lg font-semibold">{t.aside.title}</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
            {t.aside.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
