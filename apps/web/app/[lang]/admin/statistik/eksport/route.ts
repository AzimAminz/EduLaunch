import { blockerName, fieldNames } from '@/components/admin/insights/questions';
import { toCsv } from '@/lib/admin/insight-csv';
import { apiQuery, readFilters } from '@/lib/admin/insight-params';
import { getInsights } from '@/lib/admin/insights';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale } from '@/lib/i18n/locale';
import { getAccessToken, getAccount } from '@/lib/supabase/server';

/** The page's answers under its filters as one CSV (opens in Excel), one figure per line. Admins only. */
export async function GET(request: Request, { params }: { params: Promise<{ lang: string }> }) {
  const [{ lang }, account, token] = await Promise.all([params, getAccount(), getAccessToken()]);
  if (!isLocale(lang)) return new Response(null, { status: 404 });
  if (!account || !token || account.role !== 'admin') return new Response(null, { status: 403 });
  const dict = await getDictionary(lang);
  const t = dict.admin.insights;
  const filters = readFilters(Object.fromEntries(new URL(request.url).searchParams));
  const now = new Date();
  let data;
  try {
    data = await getInsights(token, apiQuery(filters, now.getTime()));
  } catch {
    return new Response(null, { status: 503 });
  }

  const field = fieldNames(data, lang);
  const rows: Array<Array<string | number>> = [[t.csv.question, t.csv.item, t.csv.measure, t.csv.value]];
  const add = (question: string, item: string, measure: string, value: number | null) => rows.push([question, item, measure, value ?? t.few]);
  rows.push([t.csv.made, now.toLocaleString('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' }), '', '']);
  if (filters.kumpulan) rows.push([t.filters.group, t.groups[filters.kumpulan], '', '']);
  if (filters.negeri) rows.push([t.states.title, filters.negeri, '', '']);
  if (filters.julat) rows.push([t.filters.range, t.filters[filters.julat], '', '']);

  for (const key of ['interest', 'match', 'blockers', 'excellent', 'pathways', 'states'] as const) {
    add(t[key].title, t.csv.base, '', data[key].base);
    if (!data[key].data) rows.push([t[key].title, t.notEnough.title, '', '']);
  }
  for (const f of data.interest.data ?? []) add(t.interest.title, field(f.id), t.csv.percent, f.percent);
  for (const f of data.match.data ?? []) for (const k of ['eligible', 'verify', 'notYet', 'unknown'] as const) add(t.match.title, field(f.id), t.match[k], f[k]);
  for (const b of data.blockers.data ?? []) add(t.blockers.title, blockerName(b, t, lang), t.csv.blocked, b.percent);
  for (const f of data.excellent.data?.fields ?? []) for (const k of ['excellent', 'others'] as const) add(t.excellent.title, field(f.id), t.excellent[k], f[k]);
  for (const p of data.excellent.data?.programmes ?? []) add(t.excellent.programmes, p.institution ? `${p.name} (${p.institution})` : p.name, t.excellent.excellent, p.percent);
  for (const g of data.pathways.data ?? [])
    for (const l of g.levels) {
      const item = `${t.groups[g.group as keyof typeof t.groups]} → ${dict.levels[l.level]}`;
      add(t.pathways.title, item, t.csv.open, l.eligible);
      add(t.pathways.title, item, t.csv.openVerify, l.verify);
    }
  for (const f of data.supply.fields) add(t.supply.title, field(f.id), t.csv.programmes, f.programmes);
  for (const s of data.states.data ?? []) for (const f of s.fields) add(t.states.title, `${s.state}: ${field(f.id)}`, t.csv.percent, f.percent);

  const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  return new Response(toCsv(rows), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="edulaunch-${lang === 'ms' ? 'statistik' : 'insights'}-${day}.csv"`, 'cache-control': 'no-store' },
  });
}
