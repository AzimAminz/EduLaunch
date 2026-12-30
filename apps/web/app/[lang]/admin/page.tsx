import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { DismissUpdates } from '@/components/admin/dismiss-updates';
import { PartsLegend, Ring, StackBar, percent } from '@/components/admin/charts';
import { answers } from '@/components/admin/insights/questions';
import { AdminIcon, type AdminIconName } from '@/components/admin/icons';
import { AdminHeading, ButtonLink, Callout, Card, IconTile, LoadError, Monogram, MoreLink, STATUS_TONE, focusRing, timeAgo, type Tone } from '@/components/admin/ui';
import { DataGaps, INFO_ONLY_GAPS, type ReviewStatus } from '@/lib/admin/api';
import { toFixCount } from '@/lib/admin/data-gaps';
import { getInsights } from '@/lib/admin/insights';
import { loadOverview } from '@/lib/admin/overview';
import { withFrom } from '@/lib/admin/trail';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

/** Admin home: what needs doing (each with its button), then the state of the catalogue and of its data. */
export default async function AdminHomePage({ params }: PageProps<'/[lang]/admin'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <AdminHome locale={lang} dict={dict} />
    </Suspense>
  );
}

const SHOWN_INSTITUTIONS = 6;

async function AdminHome({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const account = await requireRole(locale, 'admin');
  const t = dict.admin;
  const h = t.home;
  let data;
  try {
    data = await loadOverview((await getAccessToken())!);
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const { unpublished, gaps, releases, institutions, recent, statuses, careerFields, epanduan, reminders } = data;
  const now = new Date().getTime();
  const base = `/${locale}/admin`;
  const toFix = gaps ? toFixCount(gaps.items) : 0;

  // In the order they matter: people waiting first, then unfinished work, then data to complete.
  const actions: Array<{ label: string; count: number; href: string; icon: AdminIconName; tone: Tone }> = [
    { label: h.act.drafts, count: unpublished.drafts, href: `${base}/program?status=draft`, icon: 'checkCircle' as const, tone: 'ok' as const },
    { label: h.act.changes, count: unpublished.changes, href: `${base}/program?syarat=ubah`, icon: 'eyeOff' as const, tone: 'warn' as const },
    { label: h.act.gaps, count: toFix, href: `${base}/institusi`, icon: 'pulse' as const, tone: 'warn' as const },
    { label: h.act.careers, count: careerFields, href: `${base}/draf-kerjaya`, icon: 'briefcase' as const, tone: 'info' as const },
  ].filter((a) => a.count > 0);

  const updates = epanduan?.institutions ?? [];
  const finding = unpublished.drafts
    ? format(h.finding.drafts, { count: unpublished.drafts })
    : unpublished.changes
      ? format(h.finding.changes, { count: unpublished.changes })
      : toFix
        ? format(h.finding.gaps, { count: toFix })
        : careerFields
          ? format(h.finding.careers, { count: careerFields })
          : updates.length
            ? h.epanduan.title
            : reminders.length
              ? h.reminders.title
              : h.finding.clear;

  const updateText = (u: (typeof updates)[number]) =>
    [u.fresh && format(h.epanduan.fresh, { n: u.fresh }), u.changed && format(h.epanduan.changed, { n: u.changed }), u.missing && format(h.epanduan.missing, { n: u.missing })].filter(Boolean).join(' · ');

  const order: ReviewStatus[] = ['published', 'draft', 'archived'];
  const parts = statuses ? order.filter((s) => statuses[s] > 0 || s === 'published' || s === 'draft').map((s) => ({ label: t.status[s], value: statuses[s], tone: STATUS_TONE[s], href: `${base}/program?status=${s}` })) : [];
  const total = parts.reduce((n, p) => n + p.value, 0);
  const offering = [...(institutions ?? [])].filter((i) => i.programmes > 0).sort((a, b) => b.programmes - a.programmes || a.name.localeCompare(b.name, locale));
  const largest = offering[0]?.programmes ?? 1;
  const published = statuses?.published ?? 0;
  const healthy = Math.max(0, published - toFix);
  const health = percent(healthy, published);

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  const next = (releases ?? []).filter((r) => !r.sentAt && r.releaseDate >= today).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))[0];

  return (
    <>
      <AdminHeading
        title={finding}
        intro={format(h.hello, { name: account.name ?? account.email })}
        actions={
          <>
            <ButtonLink href={`${base}/institusi`} icon="rotate">
              {h.importAction}
            </ButtonLink>
            <ButtonLink href={`${base}/program/baharu`} icon="plus" primary>
              {t.programmes.add}
            </ButtonLink>
          </>
        }
      />

      {actions.length === 0 ? (
        updates.length === 0 && reminders.length === 0 && <Callout tone="ok">{h.clear}</Callout>
      ) : (
        <nav aria-label={h.todo}>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {actions.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className={`group flex h-full flex-col gap-3 rounded-[14px] border border-line bg-white p-4 transition-colors duration-150 hover:border-navy/30 ${focusRing}`}>
                  <span className="flex items-start justify-between">
                    <span className="text-[30px] font-bold leading-none tracking-[-0.02em] tabular-nums">{a.count}</span>
                    <IconTile icon={a.icon} tone={a.tone} size="sm" />
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-2 text-sm font-semibold">
                    {a.label}
                    <AdminIcon name="arrowRight" size={15} className="text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-navy motion-reduce:transition-none" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {/* Its own load: the statistics never hold up, or hide, the day's work. */}
      <Suspense fallback={<div aria-hidden className="h-[120px] animate-pulse rounded-[14px] bg-white motion-reduce:animate-none" />}>
        <StudentsAtAGlance locale={locale} dict={dict} />
      </Suspense>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {reminders.length > 0 && (
            <Card flush title={h.reminders.title} icon="calendar">
              <ul className="pb-2">
                {reminders.map((r) => (
                  <li key={r.source}>
                    <Link href={`${base}/institusi/${r.institutionId}?tab=import`} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-[#f7f9fd] sm:px-5 ${focusRing} focus-visible:ring-inset`}>
                      <Monogram shortName={r.source.toUpperCase()} name={r.source.toUpperCase()} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{h.reminders[r.kind].title}</span>
                        <span className="block text-[13px] text-muted">{h.reminders[r.kind].body}</span>
                      </span>
                      <AdminIcon name="chevronRight" size={16} className="shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {updates.length > 0 && (
            <Card flush title={h.epanduan.title} icon="rotate" action={<span className="text-[13px] text-muted">{epanduan?.checkedAt ? format(h.epanduan.checked, { when: timeAgo(epanduan.checkedAt, now, t) }) : null}</span>}>
              <ul className="pb-2">
                {updates.map((u) => (
                  <li key={u.id} className="flex items-center gap-1 pr-2 hover:bg-[#f7f9fd] sm:pr-3">
                    <Link href={`${base}/institusi/${u.id}?tab=import`} className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 sm:pl-5 ${focusRing} focus-visible:ring-inset`}>
                      <Monogram shortName={u.shortName} name={u.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{u.name}</span>
                        <span className="block text-[13px] text-muted">{updateText(u)}</span>
                      </span>
                      <AdminIcon name="chevronRight" size={16} className="text-muted" />
                    </Link>
                    <DismissUpdates locale={locale} institutionId={u.id} label={`${h.epanduan.hide}: ${u.shortName ?? u.name}`} done={h.epanduan.hidden} error={t.errors.generic} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {statuses && (
            <Card title={h.catalogue} action={<span className="text-sm text-muted">{format(h.programmeCount, { count: total })}</span>}>
              <StackBar thick label={h.catalogue} parts={parts} />
              <PartsLegend parts={parts} />
              {offering.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-3 pb-1">
                    <h3 className="text-[13px] font-medium text-muted">{h.byInstitution}</h3>
                    {offering.length > SHOWN_INSTITUTIONS && <MoreLink href={`${base}/institusi`}>{h.viewAll}</MoreLink>}
                  </div>
                  <ul className="-mx-2 flex flex-col">
                    {offering.slice(0, SHOWN_INSTITUTIONS).map((i) => (
                      <li key={i.id}>
                        <Link
                          href={`${base}/institusi/${i.id}`}
                          title={i.name}
                          aria-label={`${i.name}: ${format(h.publishedOf, { published: i.published, total: i.programmes })}`}
                          className={`grid grid-cols-[72px_minmax(0,1fr)_64px] items-center gap-3 rounded-[10px] px-2 py-2 hover:bg-bg ${focusRing}`}
                        >
                          <span className="truncate text-sm font-semibold">{i.shortName ?? i.name}</span>
                          {/* The bar's length is the number of programmes; its filled part is what students see. */}
                          <span className="block" style={{ width: `${Math.max(4, (i.programmes / largest) * 100)}%` }}>
                            <StackBar
                              label={i.name}
                              parts={[
                                { label: t.status.published, value: i.published, tone: 'ok' },
                                { label: t.status.draft, value: Math.max(0, i.programmes - i.published), tone: 'idle' },
                              ]}
                            />
                          </span>
                          <span className="text-right text-[13px] tabular-nums text-muted">
                            <span className="font-semibold text-navy">{i.published}</span>/{i.programmes}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
          {recent.length > 0 && (
            <Card flush title={h.recent} action={<MoreLink href={`${base}/program?status=draft`}>{h.viewAll}</MoreLink>}>
              <ul className="pb-2">
                {recent.map((p) => (
                  <li key={p.id}>
                    <Link href={withFrom(`${base}/program/${p.id}`, base)} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-[#f7f9fd] sm:px-5 ${focusRing} focus-visible:ring-inset`}>
                      <Monogram size="md" shortName={institutions?.find((i) => i.name === p.institutionName)?.shortName ?? null} name={p.institutionName ?? p.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="block truncate text-[13px] text-muted">{p.status === 'draft' ? t.status.draft : t.programmes.changeBadge}</span>
                      </span>
                      <span className="shrink-0 text-[13px] tabular-nums text-muted">{timeAgo(p.updatedAt, now, t)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {gaps && (
            <Card title={h.health}>
              {published === 0 ? (
                <p className="text-sm text-muted">{h.healthEmpty}</p>
              ) : (
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center xl:flex-col">
                  <Ring value={healthy} total={published} tone={health === 100 ? 'ok' : health >= 80 ? 'ok' : 'warn'} label={format(h.healthLabel, { percent: health })}>
                    <span className="text-[28px] font-bold leading-none tracking-[-0.02em] tabular-nums">{health}%</span>
                    <span className="text-[12px] text-muted">{h.complete}</span>
                  </Ring>
                  <ul className="flex w-full min-w-0 flex-col">
                    {DataGaps.map((gap) => {
                      const n = gaps.counts[gap] ?? 0;
                      const info = INFO_ONLY_GAPS.includes(gap);
                      return (
                        <li key={gap}>
                          <Link href={`${base}/institusi`} className={`flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-sm hover:bg-bg ${focusRing}`}>
                            <AdminIcon name={n === 0 ? 'check' : info ? 'info' : 'alert'} size={15} className={n === 0 ? 'text-ok' : info ? 'text-muted' : 'text-warn'} />
                            <span className={`min-w-0 flex-1 truncate ${n === 0 ? 'text-muted' : ''}`}>{t.dataGaps.gaps[gap]}</span>
                            <span className={`tabular-nums ${n === 0 ? 'text-muted' : 'font-semibold'}`}>{n}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Card>
          )}
          {next && (
            <Link href={`${base}/pengumuman-keputusan`} className={`flex items-center gap-4 rounded-[14px] border border-line bg-white p-4 hover:border-navy/30 ${focusRing}`}>
              <IconTile icon="calendar" tone="info" />
              <span className="min-w-0">
                <span className="block text-[13px] text-muted">{h.nextNotice}</span>
                <span className="block text-sm font-semibold">
                  {t.resultReleases.exams[next.exam]} {next.examYear} ·{' '}
                  {new Date(`${next.releaseDate}T00:00:00+08:00`).toLocaleDateString(locale === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })}
                </span>
              </span>
            </Link>
          )}
        </div>
      </div>
    </>
  );
}

/** The key figures of the statistics page; left out when they cannot be read. */
async function StudentsAtAGlance({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const data = await getInsights((await getAccessToken())!, '').catch(() => null);
  if (!data) return null;
  const t = dict.admin.insights;
  const { interest, match, blockers } = answers({ data, locale, dict });
  const found = [
    { title: t.interest.title, answer: interest },
    { title: t.match.title, answer: match },
    { title: t.blockers.title, answer: blockers },
  ].filter((x) => x.answer);
  return (
    <Card title={t.title} icon="users" action={<MoreLink href={`/${locale}/admin/statistik`}>{t.open}</MoreLink>}>
      {found.length ? (
        <dl className="grid gap-4 md:grid-cols-3">
          {found.map((x) => (
            <div key={x.title} className="flex flex-col gap-1">
              <dt className="text-[13px] text-muted">{x.title}</dt>
              <dd className="text-[15px] font-semibold leading-snug">{x.answer}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">
          <span className="font-semibold text-navy">{t.notEnough.title}.</span> {t.notEnough.interest}
        </p>
      )}
    </Card>
  );
}
