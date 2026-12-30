import 'server-only';
import type { z } from 'zod';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

type AdminService = 'catalogue' | 'content' | 'recommendation';

/** A refusal from the catalogue service, by its error code (forbidden, draft_exists, invalid_rule…). */
export class AdminApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls one of the services through the gateway as the signed-in admin. Never cached. */
export async function callService<T extends z.ZodType>(service: AdminService, token: string, path: string, schema: T, init: RequestInit = {}): Promise<z.infer<T>> {
  let res: Response;
  try {
    res = await fetchService(service, token, path, init);
  } catch {
    // The gateway (or the service behind it) did not answer at all.
    throw new AdminApiError('service_unavailable', 503, `The ${service} service did not answer for ${path}`);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new AdminApiError(body?.code ?? (res.status >= 502 ? 'service_unavailable' : 'generic'), res.status, body?.message ?? `Request failed (${res.status}) for ${path}`);
  }
  if (res.status === 204) return undefined as z.infer<T>;
  return schema.parse(await res.json());
}

const fetchService = (service: AdminService, token: string, path: string, init: RequestInit) =>
  fetch(`${GATEWAY_URL}/api/${service}${path}`, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
