import type { Dictionary, Locale } from '@/lib/i18n/locale';
import type { NavGroup, NavLink } from './sidebar';

type Nav = Dictionary['nav'];
type Item = { key: keyof Nav; slug: string; icon: string; also?: string[] };

// Order and grouping follow the Figma "Portal / Sidebar pelajar" component.
const GROUPS: Array<{ title?: keyof Nav; items: Item[] }> = [
  { items: [{ key: 'home', slug: 'utama', icon: 'home' }] },
  {
    title: 'groupExplore',
    items: [
      { key: 'recommendations', slug: 'cadangan', icon: 'sparkle' },
      { key: 'explore', slug: 'teroka', icon: 'compass' },
      // Comparing starts from the saved programmes, so its page belongs to this item.
      { key: 'saved', slug: 'simpanan', icon: 'bookmark', also: ['banding'] },
    ],
  },
  {
    title: 'groupPlan',
    items: [
      { key: 'meritLab', slug: 'merit-lab', icon: 'calc' },
      { key: 'roadmap', slug: 'roadmap', icon: 'route' },
    ],
  },
  {
    title: 'groupSelf',
    items: [{ key: 'interest', slug: 'penilaian-minat', icon: 'spark' }],
  },
  {
    title: 'groupHelp',
    items: [
      { key: 'documents', slug: 'dokumen', icon: 'file' },
      { key: 'askAi', slug: 'tanya-ai', icon: 'message' },
    ],
  },
];

/** Menu items that do not apply yet at a level: merit starts at Form 4, when SPM subjects and a stream exist. */
const HIDDEN_AT: Partial<Record<string, Array<keyof Nav>>> = { form1_3: ['meritLab'] };

/** The student portal menu with its labels in the page language, without the items that do not apply at `level`. */
export function studentNav(locale: Locale, nav: Nav, level?: string | null): { groups: NavGroup[] } {
  const link = (i: Item): NavLink => ({ href: `/${locale}/${i.slug}`, label: nav[i.key], icon: i.icon, also: i.also?.map((slug) => `/${locale}/${slug}`) });
  const hidden = new Set(level ? (HIDDEN_AT[level] ?? []) : []);
  return {
    groups: GROUPS.map((g) => ({ title: g.title && nav[g.title], items: g.items.filter((i) => !hidden.has(i.key)).map(link) })),
  };
}
