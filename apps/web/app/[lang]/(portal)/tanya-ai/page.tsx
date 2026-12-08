import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { AskAi } from '@/components/ask/ask-ai';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale } from '@/lib/i18n/locale';

/** Ask AI: a chat about programmes and careers, answered from approved data with sources. */
export default async function AskAiPage() {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).askAi;
  return (
    <>
      <h1 className="sr-only">{t.title}</h1>
      <AskAi locale={lang} t={t} />
    </>
  );
}
