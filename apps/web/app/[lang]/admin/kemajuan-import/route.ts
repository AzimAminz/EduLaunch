import { getImportProgress } from '@/lib/admin/api';
import { getAccessToken, getAccount } from '@/lib/supabase/server';

/**
 * A few numbers for the Import tab while ePanduan is being read (pages read, Syarat Khas left), so the tab does not
 * load the whole institution again every few seconds. Admins only.
 */
export async function GET(request: Request) {
  const [account, token] = await Promise.all([getAccount(), getAccessToken()]);
  if (!account || !token || account.role !== 'admin') return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  const code = params.get('kod') ?? '';
  const codes = (params.get('program') ?? '').split(',').filter((c) => /^[A-Z]{2}\d{7}$/.test(c)).slice(0, 1000);
  if (!/^[A-Z]{2}$/.test(code)) return new Response(null, { status: 400 });
  try {
    return Response.json(await getImportProgress(token, code, codes), { headers: { 'cache-control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
