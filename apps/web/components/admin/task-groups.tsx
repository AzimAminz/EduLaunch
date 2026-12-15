import Link from 'next/link';
import { bulkTasks, groupHref, type TaskGroup } from '@/lib/admin/task-groups';
import { withFrom } from '@/lib/admin/trail';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { AdminIcon, type AdminIconName } from './icons';
import { Chip, IconTile, RowLink, STATUS_TONE, listStyle, timeAgo, type Tone } from './ui';

const KIND: Record<'new' | 'change' | 'requirements' | 'institution', { icon: AdminIconName; tone: Tone }> = {
  new: { icon: 'programme', tone: 'info' },
  change: { icon: 'pencil', tone: 'warn' },
  requirements: { icon: 'listChecks', tone: 'idle' },
  institution: { icon: 'trash', tone: 'bad' },
};

/**
 * The review list: one row per programme with what is waiting on it (the programme, its requirements) and for how long.
 * The whole row opens it; the requirement count unfolds to open one requirement directly. With bulk actions, rows
 * get a checkbox (an institution delete never does).
 */
export function TaskGroupList({ groups, locale, dict, now, from, selectable = false }: {
  groups: TaskGroup[];
  locale: Locale;
  dict: Dictionary;
  now: number;
  /** The list's own address, so what opens can return to this tab and page. */
  from: string;
  selectable?: boolean;
}) {
  const t = dict.admin;
  const routes: Record<string, string> = dict.requirements.routes;
  return (
    <ul className={listStyle.shell}>
      {groups.map((g) => {
        const kind = g.kind === 'institution' ? 'institution' : g.programme ? (g.programme.isChange ? 'change' : 'new') : 'requirements';
        const label = { new: t.tasks.programme, change: t.tasks.change, requirements: t.tasks.onlyRequirements, institution: t.tasks.institution }[kind];
        const send = selectable ? bulkTasks(g) : [];
        return (
          <li key={g.key} className="group/row relative flex items-start gap-3 border-t border-[#edf0f5] px-4 py-3.5 transition-colors duration-150 first:border-t-0 hover:bg-[#f7f9fd] has-[input:checked]:bg-info-soft/60 has-[a:focus-visible]:bg-[#f7f9fd]">
            {selectable && (
              <span className="relative z-10 -m-2 flex size-10 items-center justify-center">
                {send.length > 0 && (
                  <>
                    <input type="checkbox" name="groups" value={g.key} aria-label={g.name} className="size-[18px] cursor-pointer accent-navy" />
                    {/* What this row stands for; the form sends the ticked rows' items only. */}
                    {send.map((x) => (
                      <span key={x.id} hidden data-group={g.key} data-item={`${x.kind}|${x.id}`} data-name={x.kind === 'requirement' ? `${g.name} · ${routes[x.entryRoute ?? ''] ?? ''}` : g.name} data-status={x.status} />
                    ))}
                  </>
                )}
              </span>
            )}
            <span className="hidden sm:block">
              <IconTile icon={KIND[kind].icon} tone={KIND[kind].tone} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="min-w-0 text-[15px] leading-snug">
                <RowLink href={withFrom(groupHref(g, locale), from)}>{g.name}</RowLink>
                {g.institutionName && g.kind !== 'institution' && <p className={listStyle.sub}>{g.institutionName}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip tone={KIND[kind].tone}>{label}</Chip>
                {g.requirements.length > 0 && (
                  <details className="group/req relative z-10 open:basis-full">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full bg-idle-soft px-2 py-0.5 text-[12px] font-semibold text-idle-ink hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 [&::-webkit-details-marker]:hidden">
                      {format(t.tasks.requirements, { count: g.requirements.length })}
                      <AdminIcon name="chevronDown" size={12} className="transition-transform group-open/req:rotate-180 motion-reduce:transition-none" />
                    </summary>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {g.requirements.map((r) => (
                        <li key={r.id}>
                          <Link href={withFrom(`/${locale}/admin/syarat/${r.id}`, from)} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line bg-white px-2.5 text-[13px] font-medium hover:border-navy/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50">
                            <span aria-hidden className={`size-2 rounded-full ${{ ok: 'bg-ok', info: 'bg-info', warn: 'bg-warn', bad: 'bg-bad', idle: 'bg-idle' }[STATUS_TONE[r.status]]}`} />
                            {format(t.tasks.requirement, { route: routes[r.entryRoute ?? ''] ?? r.entryRoute ?? '', version: r.versionNo ?? 1 })}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
              {g.returnReason && (
                <p className="flex items-start gap-1.5 text-[13px] text-bad-ink">
                  <AdminIcon name="undo" size={14} className="mt-0.5" />
                  {g.returnReason}
                </p>
              )}
            </div>
            <span className="flex shrink-0 items-center gap-2 pt-0.5 text-[13px] tabular-nums text-muted">
              {timeAgo(g.since, now, t)}
              <AdminIcon name="chevronRight" size={15} className="hidden text-muted/60 transition-transform duration-150 group-hover/row:translate-x-0.5 motion-reduce:transition-none sm:block" />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
