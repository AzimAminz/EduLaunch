import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { AnswerForm, TakeButton } from '@/components/support/answer-form';
import { ContactHandled } from '@/components/support/contact-handled';
import { AdminIcon, type AdminIconName } from '@/components/admin/icons';
import { AdminHeading, AdminTabs, Callout, Chip, EmptyState, IconTile, LoadError, buttonClass, focusRing, timeAgo, who, type Tone } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getProgramme } from '@/lib/catalogue/api';
import { closedTickets, listContactMessages, ticketQueue, type ContactMessage, type Ticket } from '@/lib/engagement/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

const TABS = ['open', 'answered', 'contact'] as const;
type Tab = (typeof TABS)[number];

const CATEGORY: Record<Ticket['category'], { icon: AdminIconName; tone: Tone }> = {
  wrong_data: { icon: 'alert', tone: 'warn' },
  account: { icon: 'users', tone: 'info' },
  other: { icon: 'message', tone: 'idle' },
};

/**
 * "Sokongan", read like a mailbox: the list on the left, the chosen message with its answer box on the right (one at
 * a time on a phone). Students' questions come oldest first, so nobody waits longest; messages from the public
 * contact form are answered by e-mail.
 */
export default async function SupportPage({ params, searchParams }: PageProps<'/[lang]/admin/sokongan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.support.title} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <Queue locale={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** One row of the list and what opens beside it. */
interface Entry {
  id: string;
  icon: AdminIconName;
  tone: Tone;
  title: string;
  text: string;
  when: string;
  note: string | null;
  /** Answered already: listed under its own heading. */
  past?: boolean;
  detail: ReactNode;
}

async function Queue({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: PageProps<'/[lang]/admin/sokongan'>['searchParams'] }) {
  const account = await requireRole(locale, 'admin');
  const t = dict.admin.support;
  const sp = await searchParams;
  const tab: Tab = TABS.find((x) => x === sp.tab) ?? 'open';
  const token = (await getAccessToken())!;
  let open: Ticket[];
  let answered: Ticket[];
  let contact: { open: ContactMessage[]; handled: ContactMessage[] };
  try {
    [open, answered, contact] = await Promise.all([ticketQueue(token), closedTickets(token), listContactMessages(token)]);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const base = `/${locale}/admin/sokongan`;
  const now = new Date().getTime();
  const entries = tab === 'contact' ? contactEntries(dict, account.id, contact, now) : await ticketEntries(locale, dict, account.id, tab === 'open' ? open : answered, now);
  // On a wide screen the first message is open from the start; a phone shows the list until one is chosen.
  const asked = entries.find((x) => x.id === sp.id);
  const shown = asked ?? entries[0];
  const href = (id?: string) => {
    const q = new URLSearchParams([...(tab === 'open' ? [] : [['tab', tab]]), ...(id ? [['id', id]] : [])]);
    return q.size ? `${base}?${q}` : base;
  };
  const list = (items: Entry[]) => (
    <ul className="flex flex-col">
      {items.map((x) => (
        <li key={x.id} className="border-t border-[#edf0f5] first:border-t-0">
          <Link
            href={href(x.id)}
            aria-current={x.id === shown?.id ? 'true' : undefined}
            className={`flex items-start gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[#f7f9fd] lg:aria-[current=true]:bg-info-soft/60 ${focusRing}`}
          >
            <IconTile icon={x.icon} tone={x.tone} size="sm" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-semibold">{x.title}</span>
                <span className="shrink-0 text-[12px] text-muted">{x.when}</span>
              </span>
              <span className="line-clamp-2 break-words text-[13px] text-muted">{x.text}</span>
              {x.note && <span className="text-[12px] font-medium text-info-ink">{x.note}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const past = entries.filter((x) => x.past);
  const fresh = entries.filter((x) => !x.past);

  return (
    <>
      <AdminTabs
        label={t.title}
        items={TABS.map((x) => ({
          href: x === 'open' ? base : `${base}?tab=${x}`,
          label: t.tabs[x],
          icon: x === 'open' ? 'message' : x === 'answered' ? 'check' : 'mail',
          current: x === tab,
          count: x === 'open' ? open.length : x === 'answered' ? answered.length : contact.open.length,
          alert: x !== 'answered',
        }))}
      />
      {entries.length === 0 || !shown ? (
        <EmptyState text={t.empty[tab]} done />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className={`overflow-hidden rounded-[14px] border border-line bg-white lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto ${asked ? 'max-lg:hidden' : ''}`}>
            {fresh.length > 0 && list(fresh)}
            {past.length > 0 && (
              <>
                <h2 className="border-y border-line bg-[#fafbfd] px-4 py-2 text-[12px] font-semibold text-muted first:border-t-0">{t.contact.handled}</h2>
                {list(past)}
              </>
            )}
          </div>
          {/* The key starts the answer box afresh for another message. */}
          <article key={shown.id} className={`flex min-w-0 flex-col gap-4 rounded-[14px] border border-line bg-white p-4 sm:p-5 ${asked ? '' : 'max-lg:hidden'}`}>
            <Link href={href()} className={`${buttonClass('ghost', 'sm')} -ml-2 self-start lg:hidden`}>
              <AdminIcon name="arrowLeft" size={15} />
              {t.back}
            </Link>
            {shown.detail}
          </article>
        </div>
      )}
    </>
  );
}

const Message = ({ children }: { children: string }) => <p className="whitespace-pre-line break-words rounded-[12px] bg-bg px-4 py-3 text-[15px] leading-relaxed">{children}</p>;

async function ticketEntries(locale: Locale, dict: Dictionary, me: string, list: Ticket[], now: number): Promise<Entry[]> {
  const t = dict.admin.support;
  const ids = [...new Set(list.flatMap((x) => (x.programId ? [x.programId] : [])))];
  const names = new Map((await Promise.all(ids.map((id) => getProgramme(id).then((p) => [id, p.name] as const).catch(() => null)))).filter((x): x is readonly [string, string] => x !== null));
  return list.map((x) => {
    const when = x.createdAt ? timeAgo(x.createdAt, now, dict.admin) : '';
    const handler = who(x.assignedAdminId, me, dict.admin);
    const category = dict.help.form.categories[x.category];
    return {
      id: x.id,
      ...CATEGORY[x.category],
      title: (x.programId && names.get(x.programId)) || category,
      text: x.message,
      when,
      note: x.status === 'in_progress' ? format(t.handledBy, { who: handler }) : null,
      detail: (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
              <Chip tone={CATEGORY[x.category].tone} icon={CATEGORY[x.category].icon}>
                {category}
              </Chip>
              {when}
              {x.status === 'in_progress' && <span>· {format(t.handledBy, { who: handler })}</span>}
            </div>
            {x.status === 'open' && <TakeButton id={x.id} t={t} />}
          </div>
          <Message>{x.message}</Message>
          {x.programId && (
            <Link href={`/${locale}/admin/program/${x.programId}`} className={`${buttonClass('secondary')} max-w-full self-start`}>
              <AdminIcon name="programme" size={16} className="shrink-0" />
              <span className="truncate">{names.get(x.programId) ?? t.programme}</span>
              <AdminIcon name="chevronRight" size={14} className="shrink-0" />
            </Link>
          )}
          {x.status === 'closed' ? (
            x.adminReply && (
              <div className="flex flex-col gap-1.5 rounded-[12px] bg-ok-soft px-4 py-3 text-ok-ink">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold">
                  <AdminIcon name="check" size={13} />
                  {format(t.answeredBy, { who: handler })}
                </p>
                <p className="whitespace-pre-line break-words text-sm">{x.adminReply}</p>
              </div>
            )
          ) : x.status === 'open' || x.assignedAdminId === me ? (
            <AnswerForm id={x.id} t={t} />
          ) : (
            <Callout tone="info">{t.otherAdmin}</Callout>
          )}
        </>
      ),
    };
  });
}

/** The public contact form's messages: new ones to answer by e-mail, then those answered in the last 30 days. */
function contactEntries(dict: Dictionary, me: string, contact: { open: ContactMessage[]; handled: ContactMessage[] }, now: number): Entry[] {
  const t = dict.admin.support;
  const categories = dict.site.pages.contact.categories;
  const entry = (m: ContactMessage, past: boolean): Entry => {
    const when = timeAgo(m.createdAt, now, dict.admin);
    return {
      id: m.id,
      icon: past ? 'check' : 'mail',
      tone: past ? 'ok' : 'info',
      title: m.name,
      text: m.message,
      when,
      note: null,
      past,
      detail: (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <Chip tone="info">{categories[m.category]}</Chip>
            {when}
            {past && <span>· {format(t.contact.handledBy, { who: who(m.handledBy, me, dict.admin) })}</span>}
          </div>
          <p className="break-words text-sm">
            <span className="font-semibold">{m.name}</span> <span className="text-muted">· {m.email}</span>
          </p>
          <Message>{m.message}</Message>
          {!past && (
            <div className="flex flex-wrap items-start gap-2">
              <a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(t.contact.subject)}`} className={buttonClass('primary')}>
                <AdminIcon name="mail" size={16} />
                {t.contact.replyByEmail}
              </a>
              <ContactHandled id={m.id} t={{ ...t.contact, generic: t.errors.generic }} />
            </div>
          )}
        </>
      ),
    };
  };
  return [...contact.open.map((m) => entry(m, false)), ...contact.handled.map((m) => entry(m, true))];
}
