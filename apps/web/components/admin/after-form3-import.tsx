'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { confirmPackagesChecked, loadAfterForm3Drafts, readKvPortal, type AdminFormState } from '@/lib/admin/actions';
import type { AfterForm3Status } from '@/lib/admin/api';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { ImportSteps, type Step } from './import-steps';
import { AdminIcon } from './icons';
import { Callout, Card, Explain, IconText, buttonClass, type Tone } from './ui';

type T = Dictionary['admin'];
interface Common {
  locale: Locale;
  institutionId: string;
  /** Programmes this institution has now; with none, the data that comes with EduLaunch can be added at once. */
  programmes: number;
  t: T;
}
/** Items of one kind of change shown before the rest is folded away. */
const SHOWN = 5;
const REFRESH_MS = 5000;

/** Kolej Vokasional: read from KPM's own portal (by the service each July, or now), checked, then made into drafts. */
export function KvImport({ locale, institutionId, programmes, kv, readWhen, t }: Common & { kv: AfterForm3Status['kv']; readWhen: string | null }) {
  const m = t.institutions.afterForm3;
  const router = useRouter();
  const [readState, onRead, starting] = useFormAction<AdminFormState>(readKvPortal, {});
  const [loadState, onLoad, loading] = useFormAction<AdminFormState>(loadAfterForm3Drafts, {});
  const running = kv.last?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [running, router]);

  const c = kv.changes;
  const groups: Array<[string, string[]]> = c
    ? ([
        [m.kv.newColleges, c.newColleges],
        [m.kv.goneColleges, c.goneColleges],
        [m.kv.newOffers, c.newOffers],
        [m.kv.goneOffers, c.goneOffers],
        [m.kv.renamedCourses, c.renamedCourses],
        [m.kv.changedDescriptions, c.changedDescriptions],
      ] as Array<[string, string[]]>).filter(([, items]) => items.length > 0)
    : [];
  const canLoad = !running && (c !== null || programmes === 0);
  const facts = format(m.kv.facts, { session: kv.session, courses: kv.courses, colleges: kv.colleges });

  const steps: Step[] = [
    {
      title: m.kv.read,
      state: running ? 'current' : kv.last?.status === 'failed' ? 'bad' : kv.due ? 'current' : 'done',
      body: running ? (
        <p role="status">{format(m.kv.reading, { pages: kv.last!.pagesRead })}</p>
      ) : (
        <>
          <p>{facts}</p>
          {readWhen && <p>{format(kv.last!.status === 'failed' ? m.kv.failed : kv.last!.status === 'not_open' ? m.kv.notOpen : m.kv.readWhen, { when: readWhen, session: kv.expectedSession })}</p>}
        </>
      ),
      action: (
        <form onSubmit={onRead}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" disabled={starting || running || loading} className={buttonClass('secondary', 'sm')}>
            <IconText icon="rotate" busy={starting || running}>
              {m.kv.readNow}
            </IconText>
          </button>
        </form>
      ),
    },
    {
      title: m.kv.review,
      state: running ? 'todo' : c ? 'current' : 'done',
      body: <p>{!c ? m.kv.nothingNew : groups.length ? m.kv.reviewBelow : m.kv.yearOnly}</p>,
    },
    {
      title: m.drafts,
      state: canLoad ? 'current' : running ? 'todo' : 'done',
      body: <p>{canLoad ? m.draftsNow : m.draftsDone}</p>,
      action: canLoad ? <LoadButton locale={locale} source="kv" onLoad={onLoad} busy={loading} label={m.load} /> : <ToProgrammes locale={locale} institutionId={institutionId} label={m.toProgrammes} />,
    },
  ];

  return (
    <Card>
      <Heading title={m.kv.title} how={m.how}>
        {m.kv.intro}
      </Heading>
      <ImportSteps label={m.kv.title} steps={steps} />
      {!starting && readState.error && <Callout tone="bad" role="alert">{t.errors[readState.error]}</Callout>}
      {!kv.conditionsKnown && <Callout tone="warn">{m.kv.conditionsChanged}</Callout>}
      <LoadResult state={loadState} busy={loading} t={t} />
      {groups.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">{format(m.kv.changesTitle, { session: kv.session })}</h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            {groups.map(([label, items]) => (
              <div key={label} className="min-w-0 text-sm">
                <dt className="font-semibold">
                  {label} <span className="font-medium tabular-nums text-muted">({items.length})</span>
                </dt>
                <dd className="mt-1">
                  <ChangeList items={items.slice(0, SHOWN)} />
                  {items.length > SHOWN && (
                    <details>
                      <summary className="cursor-pointer py-1 text-[13px] font-semibold text-info-ink">{format(m.more, { n: items.length - SHOWN })}</summary>
                      <div className="max-h-[260px] overflow-y-auto" data-lenis-prevent>
                        <ChangeList items={items.slice(SHOWN)} />
                      </div>
                    </details>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <Sources label={m.sources} links={kv.sources.map((url, n) => ({ url, label: m.kv.sourceNames[n] ?? url }))} />
    </Card>
  );
}

/** KPM's schools: the packages follow circulars, which an admin reads once a year and confirms here. */
export function KpmImport({ locale, institutionId, programmes, kpm, checkedOn, t }: Common & { kpm: AfterForm3Status['kpm']; checkedOn: string }) {
  const m = t.institutions.afterForm3;
  const [checkState, onCheck, checking] = useFormAction<AdminFormState>(confirmPackagesChecked, {});
  const [loadState, onLoad, loading] = useFormAction<AdminFormState>(loadAfterForm3Drafts, {});
  return (
    <Card>
      <Heading title={m.kpm.title} how={m.how}>
        {m.kpm.intro}
      </Heading>
      <Callout
        tone={kpm.due ? 'warn' : 'ok'}
        action={
          kpm.due ? (
            <form onSubmit={onCheck}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" disabled={checking} className={buttonClass('primary', 'sm')}>
                <IconText icon="check" busy={checking}>
                  {m.kpm.confirm}
                </IconText>
              </button>
            </form>
          ) : undefined
        }
      >
        <p className="font-semibold">{format(m.kpm.checked, { date: checkedOn })}</p>
        <p>{kpm.due ? m.kpm.dueBody : m.kpm.okBody}</p>
      </Callout>
      {!checking && checkState.error && <Callout tone="bad" role="alert">{t.errors[checkState.error]}</Callout>}
      <Sources label={m.sources} links={kpm.sources.map((url, n) => ({ url, label: m.kpm.sourceNames[n] ?? url }))} />
      <div className="flex flex-col gap-2 border-t border-line pt-4 text-sm">
        <h3 className="font-semibold">{format(m.kpm.packages, { n: kpm.packages.length })}</h3>
        <ul className="grid gap-x-6 gap-y-1 text-muted sm:grid-cols-2">
          {kpm.packages.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <div className="pt-1">
          {programmes === 0 ? <LoadButton locale={locale} source="kpm" onLoad={onLoad} busy={loading} label={m.load} /> : <ToProgrammes locale={locale} institutionId={institutionId} label={m.toProgrammes} />}
        </div>
      </div>
      <LoadResult state={loadState} busy={loading} t={t} />
    </Card>
  );
}

function Heading({ title, how, children }: { title: string; how: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <Explain label={how}>{children}</Explain>
    </div>
  );
}

function LoadButton({ locale, source, onLoad, busy, label }: { locale: Locale; source: 'kv' | 'kpm'; onLoad: React.ComponentProps<'form'>['onSubmit']; busy: boolean; label: string }) {
  return (
    <form onSubmit={onLoad}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />
      <button type="submit" disabled={busy} className={buttonClass('primary', 'sm')}>
        <IconText icon="draft" busy={busy}>
          {label}
        </IconText>
      </button>
    </form>
  );
}

const ToProgrammes = ({ locale, institutionId, label }: { locale: Locale; institutionId: string; label: string }) => (
  <Link href={`/${locale}/admin/institusi/${institutionId}?tab=program`} className={buttonClass('secondary', 'sm')}>
    <IconText icon="arrowRight">{label}</IconText>
  </Link>
);

/** What making the drafts did, with anything that still needs the admin named. */
function LoadResult({ state, busy, t }: { state: AdminFormState; busy: boolean; t: T }) {
  const m = t.institutions.afterForm3;
  if (busy) return null;
  if (state.error) return <Callout tone="bad" role="alert">{t.errors[state.error]}</Callout>;
  const r = state.afterForm3;
  if (!r) return null;
  const tone: Tone = r.noLongerListed.length || r.leftToAdmin.length || r.withoutRequirement ? 'warn' : 'ok';
  return (
    <Callout tone={tone} role="status">
      <p className="font-semibold">{format(m.result, { created: r.newProgrammes.length, updated: r.updatedDrafts.length, proposed: r.proposedChanges.length })}</p>
      {r.leftToAdmin.length > 0 && <p>{format(m.left, { names: r.leftToAdmin.join(', ') })}</p>}
      {r.noLongerListed.length > 0 && <p>{format(m.gone, { names: r.noLongerListed.join(', ') })}</p>}
      {r.withoutRequirement > 0 && <p>{format(m.withoutRequirement, { n: r.withoutRequirement })}</p>}
    </Callout>
  );
}

const ChangeList = ({ items }: { items: string[] }) => (
  <ul className="flex flex-col gap-0.5 text-[13px] text-muted">
    {items.map((x) => (
      <li key={x}>{x}</li>
    ))}
  </ul>
);

function Sources({ label, links }: { label: string; links: Array<{ url: string; label: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
      <span className="font-medium text-muted">{label}</span>
      {links.map((l) => (
        <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-info-ink hover:underline">
          <AdminIcon name="external" size={14} className="shrink-0" />
          {l.label}
        </a>
      ))}
    </div>
  );
}
