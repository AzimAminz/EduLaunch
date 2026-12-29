'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { choosePlan, clearPlan, loadProgrammeCareers } from '@/lib/roadmap/actions';
import type { NodeInfo, Range, TreeNode } from '@/lib/roadmap/tree';

type T = Dictionary['roadmap']['tree'];
type Routes = Dictionary['roadmap']['routes'];

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));
const rm = (n: number) => `RM${n.toLocaleString('en-MY')}`;
const range = (r: Range) => (r.min === r.max ? rm(r.min) : `${rm(r.min)}–${rm(r.max)}`);

const TONE: Record<TreeNode['tone'], string> = {
  now: 'bg-yellow',
  plan: 'bg-mint ring-2 ring-[#1f8a5b]',
  plain: 'bg-blue hover:bg-[#d3e0fb]',
  muted: 'border-2 border-dashed border-line bg-white text-muted hover:bg-bg',
};

interface RoadmapTreeProps {
  lang: Locale;
  t: T;
  routes: Routes;
  root: TreeNode;
  /** Ids from the root to where the student's plan is, opened at first. */
  initialOpen: string[];
  /** Level names for the column headings on wide screens. */
  columns: string[];
  links: { results: string; recommendations: string; interest: string; profile: string };
}

/**
 * The roadmap as a tree the student opens one branch at a time. Pressing a node opens its branch and a panel with
 * its details and one main action (make it my target, choose this career), so the page itself stays short.
 */
export function RoadmapTree({ lang, t, routes, root, initialOpen, columns, links }: RoadmapTreeProps) {
  const [open, setOpen] = useState<string[]>(initialOpen);
  const [selected, setSelected] = useState<TreeNode | null>(null);
  const [loaded, setLoaded] = useState<Record<string, TreeNode[]>>({});
  const [loading, setLoading] = useState<string | null>(null);

  const childrenOf = (node: TreeNode) => (node.lazy ? (loaded[node.id] ?? []) : node.children);

  const load = (node: TreeNode, force = false) => {
    if (!node.lazy || node.info.kind !== 'programme' || (!force && loaded[node.id])) return;
    const programId = node.info.programId;
    setLoading(node.id);
    void loadProgrammeCareers(programId, lang).then((careers) => {
      setLoaded((prev) => ({ ...prev, [node.id]: careers }));
      setLoading((id) => (id === node.id ? null : id));
    });
  };

  // The planned programme's careers are shown from the start.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    let level: TreeNode[] = root.children;
    for (const id of initialOpen) {
      const node = level.find((n) => n.id === id);
      if (!node) break;
      if (node.lazy) load(node);
      level = node.children;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const press = (node: TreeNode, depth: number) => {
    setOpen((prev) => [...prev.slice(0, depth), node.id]);
    load(node);
    setSelected(node);
  };

  const branch = (nodes: TreeNode[], depth: number): ReactNode => (
    <ul>
      {nodes.map((node) => {
        const isOpen = open[depth] === node.id;
        const kids = childrenOf(node);
        return (
          <li key={node.id}>
            <NodeButton node={node} t={t} open={isOpen} expandable={node.lazy || node.children.length > 0} busy={loading === node.id} onPress={() => press(node, depth)} />
            {isOpen && kids.length > 0 && branch(kids, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <div className="hidden gap-[28px] pb-1 lg:flex" aria-hidden>
        {columns.map((c) => (
          <p key={c} className="w-[190px] shrink-0 text-[12px] font-semibold uppercase tracking-wide text-muted">
            {c}
          </p>
        ))}
      </div>
      <div className="overflow-x-auto pb-2">
        <ul className="roadmap-tree" aria-label={t.label}>
          <li>
            <NodeButton node={root} t={t} open expandable={false} busy={false} onPress={() => setSelected(root)} />
            {root.children.length > 0 && branch(root.children, 0)}
          </li>
        </ul>
      </div>
      <Sheet node={selected} onClose={() => setSelected(null)} lang={lang} t={t} routes={routes} links={links} onSaved={(node) => node && load(node, true)} findProgramme={(programId) => findNode(root, `p:${programId}`)} />
    </>
  );
}

function findNode(root: TreeNode, id: string): TreeNode | null {
  if (root.id === id) return root;
  for (const c of root.children) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return null;
}

function NodeButton({ node, t, open, expandable, busy, onPress }: { node: TreeNode; t: T; open: boolean; expandable: boolean; busy: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-expanded={expandable ? open : undefined}
      className={`roadmap-node group flex min-h-[52px] w-full max-w-[420px] items-center gap-2 rounded-[14px] px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy ${TONE[node.tone]}`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[14px] font-semibold leading-snug">
          {node.tone === 'plan' && (
            <span aria-hidden className="mr-1 text-[#1f8a5b]">
              ✓
            </span>
          )}
          {node.tone === 'plan' && <span className="sr-only">{t.onPlan} </span>}
          {node.title}
        </span>
        {node.sub && <span className="truncate text-[12px] text-muted">{busy ? t.loading : node.sub}</span>}
        {!node.sub && busy && <span className="truncate text-[12px] text-muted">{t.loading}</span>}
      </span>
      {expandable && (
        <span aria-hidden className={`shrink-0 text-[16px] text-muted transition-transform ${open ? 'rotate-90 lg:rotate-0' : ''}`}>
          ›
        </span>
      )}
    </button>
  );
}

/**
 * The detail panel: from the right on wide screens, from the bottom on a phone. A native dialog, so Escape closes it
 * and focus stays inside; pressing outside closes it too.
 */
function Sheet({ node, onClose, lang, t, routes, links, onSaved, findProgramme }: {
  node: TreeNode | null;
  onClose: () => void;
  lang: Locale;
  t: T;
  routes: Routes;
  links: RoadmapTreeProps['links'];
  onSaved: (programme: TreeNode | null) => void;
  findProgramme: (programId: string) => TreeNode | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (node && !dialog.open) dialog.showModal();
    if (!node && dialog.open) dialog.close();
    setFailed(false);
  }, [node]);

  const save = (choice: { programId: string | null; career: string | null; nec: string | null }) =>
    start(async () => {
      const { ok } = await choosePlan(choice);
      setFailed(!ok);
      if (ok) {
        onSaved(choice.programId ? findProgramme(choice.programId) : null);
        onClose();
      }
    });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="node-title"
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[22px] bg-white p-0 text-navy shadow-xl backdrop:bg-navy/30 lg:inset-y-0 lg:left-auto lg:right-0 lg:h-dvh lg:max-h-none lg:w-[400px] lg:rounded-none lg:rounded-l-[22px]"
    >
      {node && (
        <div className="flex min-h-full flex-col gap-4 p-5 sm:p-6">
          <div className="mx-auto h-1 w-10 rounded-full bg-line lg:hidden" aria-hidden />
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t.kinds[kindOf(node.info)]}</p>
              <h2 id="node-title" className="text-[20px] font-bold leading-tight">
                {node.title}
              </h2>
            </div>
            <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-bg text-[20px] hover:bg-line" aria-label={t.close}>
              ×
            </button>
          </div>
          <Detail node={node} lang={lang} t={t} routes={routes} links={links} pending={pending} onSave={save} onClose={onClose} />
          {failed && <p className="text-[13px] text-[#b33a35]">{t.saveError}</p>}
        </div>
      )}
    </dialog>
  );
}

const kindOf = (info: NodeInfo): keyof T['kinds'] => (info.kind === 'work' || info.kind === 'degree' || info.kind === 'both' ? 'path' : info.kind === 'interest' ? 'stream' : info.kind);

function Facts({ rows }: { rows: Array<[string, ReactNode] | null | false> }) {
  const shown = rows.filter((r): r is [string, ReactNode] => Boolean(r));
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-[14px] bg-bg p-4 text-[14px]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const primary = 'inline-flex h-12 w-full items-center justify-center rounded-[12px] bg-navy px-5 text-[15px] font-semibold text-white hover:bg-navy/90 disabled:opacity-60';
const secondary = 'inline-flex h-12 w-full items-center justify-center rounded-[12px] border border-line bg-white px-5 text-[15px] font-semibold hover:bg-bg';

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex flex-col gap-2 pt-2">{children}</div>;
}

function Detail({ node, lang, t, routes, links, pending, onSave, onClose }: {
  node: TreeNode;
  lang: Locale;
  t: T;
  routes: Routes;
  links: RoadmapTreeProps['links'];
  pending: boolean;
  onSave: (choice: { programId: string | null; career: string | null; nec: string | null }) => void;
  onClose: () => void;
}) {
  const info = node.info;
  const onPlan = node.tone === 'plan';
  switch (info.kind) {
    case 'now':
      return (
        <>
          <p className="text-[15px]">{t.now.body}</p>
          <Actions>
            <button type="button" onClick={onClose} className={primary}>
              {t.now.start}
            </button>
            <Link href={links.profile} className={secondary}>
              {t.now.change}
            </Link>
          </Actions>
        </>
      );
    case 'route':
      return (
        <>
          <p className="text-[15px]">{routes[info.route].detail}</p>
          <Facts rows={[[t.route.matches, info.count ? fill(t.route.count, { count: info.count }) : t.route.none]]} />
          <Actions>
            {info.count > 0 ? (
              <button type="button" onClick={onClose} className={primary}>
                {t.route.pick}
              </button>
            ) : (
              <Link href={links.results} className={primary}>
                {t.route.complete}
              </Link>
            )}
            <Link href={links.recommendations} className={secondary}>
              {t.route.all}
            </Link>
          </Actions>
        </>
      );
    case 'programme':
      return (
        <>
          <Facts
            rows={[
              [t.programme.institution, info.institution],
              [t.programme.level, info.level],
              info.semesters !== null && [t.programme.duration, fill(t.programme.semesters, { count: info.semesters })],
              info.eligibility !== null && [t.programme.status, t.programme.eligibility[info.eligibility]],
              info.merit !== null && [fill(t.programme.merit, { year: info.merit.intakeYear }), info.merit.value.toFixed(2)],
            ]}
          />
          <p className="text-[13px] text-muted">{onPlan ? t.programme.isTarget : t.programme.hint}</p>
          <Actions>
            {onPlan ? (
              <button type="button" onClick={onClose} className={primary}>
                {t.programme.seeCareers}
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => onSave({ programId: info.programId, career: null, nec: null })} className={primary}>
                {pending ? t.saving : t.programme.choose}
              </button>
            )}
            <Link href={`/${lang}/teroka/${info.programId}`} className={secondary}>
              {t.programme.open}
            </Link>
          </Actions>
        </>
      );
    case 'career':
      return (
        <>
          <Facts
            rows={[
              info.salary !== null && [fill(t.career.salary, { qualification: info.salary.qualification }), rm(info.salary.amount)],
              info.critical && [t.career.demand, t.career.critical],
              info.occupations.length > 0 && [t.career.examples, info.occupations.join(', ')],
            ]}
          />
          <p className="text-[12px] text-muted">{info.source === 'masco' ? t.career.sourceMasco : t.career.sourceEpanduan}</p>
          <Actions>
            {onPlan ? (
              <p className="rounded-[12px] bg-mint px-4 py-3 text-center text-[14px] font-semibold">{t.career.chosen}</p>
            ) : (
              <button type="button" disabled={pending} onClick={() => onSave({ programId: info.programId, career: info.title, nec: info.nec })} className={primary}>
                {pending ? t.saving : t.career.choose}
              </button>
            )}
            {info.code && (
              <a href={`https://emasco.mohr.gov.my/masco/${info.code}`} target="_blank" rel="noreferrer" className={secondary}>
                {t.career.emasco}
              </a>
            )}
          </Actions>
        </>
      );
    case 'stream':
      return (
        <>
          <Facts
            rows={[
              info.fit !== null && [t.stream.fit, t.stream.levels[info.fit]],
              info.colleges > 0 && [t.stream.offeredAt, info.colleges > 1 ? fill(t.nodes.colleges, { count: info.colleges }) : info.campus],
            ]}
          />
          <Actions>
            <Link href={`/${lang}/teroka/${info.programId}`} className={primary}>
              {t.stream.open[info.branch]}
            </Link>
          </Actions>
        </>
      );
    case 'branch':
      return (
        <>
          <p className="text-[15px]">{t.branch[info.branch].body}</p>
          <Facts
            rows={[
              [t.branch.duration, t.branch[info.branch].duration],
              [t.branch.award, t.branch[info.branch].award],
              [t.branch.next, t.branch[info.branch].next],
              [t.branch.apply, t.branch[info.branch].apply],
            ]}
          />
          {info.count === 0 && <p className="text-[13px] text-muted">{t.branch.empty}</p>}
          <Actions>
            {info.count > 0 && (
              <button type="button" onClick={onClose} className={primary}>
                {t.branch[info.branch].pick}
              </button>
            )}
            <Link href={links.recommendations} className={secondary}>
              {t.route.all}
            </Link>
          </Actions>
        </>
      );
    case 'interest':
      return (
        <>
          <p className="text-[15px]">{t.stream.interestBody}</p>
          <Actions>
            <Link href={links.interest} className={primary}>
              {t.stream.interest}
            </Link>
          </Actions>
        </>
      );
    case 'work':
      return (
        <>
          <p className="text-[15px]">{t.work.body}</p>
          {info.pay && <Facts rows={[[t.work.pay, range(info.pay)]]} />}
          <Actions>
            {!info.hasResult || !info.hasField ? (
              <Link href={links.results} className={primary}>
                {info.hasResult ? t.work.chooseField : t.addResult}
              </Link>
            ) : (
              <button type="button" onClick={onClose} className={primary}>
                {t.work.pick}
              </button>
            )}
          </Actions>
        </>
      );
    case 'degree':
      return (
        <>
          <p className="text-[15px]">{t.degree.body}</p>
          <Actions>
            {!info.hasResult || info.count === 0 ? (
              <Link href={links.results} className={primary}>
                {t.degree.complete}
              </Link>
            ) : (
              <button type="button" onClick={onClose} className={primary}>
                {t.degree.pick}
              </button>
            )}
            <Link href={links.recommendations} className={secondary}>
              {t.route.all}
            </Link>
          </Actions>
        </>
      );
    case 'both':
      return (
        <>
          <p className="text-[15px]">{t.both.body}</p>
          {info.compared && (
            <>
              <p className="text-[13px] text-muted">{t.both.compare}</p>
              <Facts
                rows={[
                  [t.both.now, range(info.compared.diploma)],
                  [t.both.later, range(info.compared.degree)],
                ]}
              />
              <p className="text-[12px] text-muted">{t.career.sourceMasco}</p>
            </>
          )}
        </>
      );
    case 'more':
      return (
        <>
          <p className="text-[15px]">{fill(t.more.body, { count: info.count })}</p>
          <Actions>
            <Link href={info.href} className={primary}>
              {t.route.all}
            </Link>
          </Actions>
        </>
      );
  }
}

/** The three steps of a plan, what the student chose for each, and what to do next. */
export function PlanSteps({ t, steps, hint, canClear }: { t: T; steps: Array<{ label: string; value: string | null }>; hint: string; canClear: boolean }) {
  const [pending, start] = useTransition();
  const current = steps.findIndex((s) => !s.value);
  return (
    <section aria-labelledby="plan-steps" className="flex flex-col gap-3 rounded-[22px] bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="plan-steps" className="text-[17px] font-bold">
          {t.steps.title}
        </h2>
        {canClear && (
          <button type="button" disabled={pending} onClick={() => start(async () => void (await clearPlan()))} className="text-[13px] font-semibold text-muted underline underline-offset-2 hover:text-navy disabled:opacity-60">
            {t.steps.clear}
          </button>
        )}
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {steps.map((s, i) => {
          const done = Boolean(s.value);
          const now = i === current;
          return (
            <li key={s.label} className={`flex min-w-0 flex-col gap-1 rounded-[14px] px-3 py-2.5 ${done ? 'bg-mint' : now ? 'bg-cream ring-2 ring-yellow' : 'bg-bg'}`} aria-current={now ? 'step' : undefined}>
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                <span aria-hidden className={`grid size-5 place-items-center rounded-full text-[11px] text-white ${done ? 'bg-[#1f8a5b]' : 'bg-navy'}`}>
                  {done ? '✓' : i + 1}
                </span>
                {s.label}
              </span>
              <span className={`line-clamp-2 text-[13px] ${done ? 'font-semibold' : 'text-muted'}`}>{s.value ?? t.steps.empty}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-[14px]">{hint}</p>
    </section>
  );
}
