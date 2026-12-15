import 'server-only';
import { z } from 'zod';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

/** A notice for the student. `type` decides the wording (in the page language); `message` is the stored English text. */
const Notification = z.object({
  id: z.uuid(),
  programId: z.uuid().nullable(),
  type: z.string(),
  message: z.string(),
  /** Details by type (results_released: { exam, year }). */
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  readAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
});
export type Notification = z.infer<typeof Notification>;

async function call<T extends z.ZodType>(token: string, path: string, schema: T, init: RequestInit = {}): Promise<z.infer<T>> {
  const res = await fetch(`${GATEWAY_URL}/api/engagement${path}`, {
    ...init,
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Engagement request failed (${res.status}) for ${path}`);
  return schema.parse(await res.json());
}

/** The student's latest notices (up to 50), newest first. */
export const listNotifications = (token: string) => call(token, '/me/notifications', z.array(Notification));
export const unreadNotificationCount = (token: string) => call(token, '/me/notifications/unread-count', z.object({ count: z.number() }));
export const markAllNotificationsRead = (token: string) => call(token, '/me/notifications/read-all', z.object({ ok: z.boolean() }), { method: 'POST' });
export const markNotificationRead = (token: string, id: string) => call(token, `/me/notifications/${encodeURIComponent(id)}/read`, z.object({ ok: z.boolean() }), { method: 'POST' });

/** A question a student sent to the EduLaunch team, and the answer once an admin closes it. */
const Ticket = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  category: z.enum(['wrong_data', 'account', 'other']),
  programId: z.uuid().nullable(),
  message: z.string(),
  assignedAdminId: z.uuid().nullable(),
  adminReply: z.string().nullable(),
  status: z.enum(['open', 'in_progress', 'closed']),
  closedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date().optional(),
});
export type Ticket = z.infer<typeof Ticket>;
export type TicketCategory = Ticket['category'];

/** A refused request with the service's error code (e.g. too_many_open). */
export class EngagementError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`Engagement request failed (${status}${code ? `, ${code}` : ''})`);
  }
}

/** A POST to the engagement service; `token` is null only for the public contact form. */
async function send<T extends z.ZodType>(token: string | null, path: string, schema: T, body?: unknown): Promise<z.infer<T>> {
  const res = await fetch(`${GATEWAY_URL}/api/engagement${path}`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body ?? {}),
    cache: 'no-store',
  });
  if (!res.ok) {
    const code = await res
      .json()
      .then((b: { code?: unknown }) => (typeof b.code === 'string' ? b.code : undefined))
      .catch(() => undefined);
    throw new EngagementError(res.status, code);
  }
  return schema.parse(await res.json());
}

export const openTicket = (token: string, body: { category: TicketCategory; programId: string | null; message: string }) => send(token, '/tickets', Ticket, body);
export const myTickets = (token: string) => call(token, '/tickets/mine', z.array(Ticket));
/** Admin: questions still open (oldest first) and those answered in the last 30 days. */
export const ticketQueue = (token: string) => call(token, '/tickets/queue', z.array(Ticket));
export const closedTickets = (token: string) => call(token, '/tickets/closed', z.array(Ticket));
export const claimTicket = (token: string, id: string) => send(token, `/tickets/${encodeURIComponent(id)}/claim`, Ticket);
export const closeTicket = (token: string, id: string, reply: string) => send(token, `/tickets/${encodeURIComponent(id)}/close`, Ticket, { reply });

/** A message from the public contact form, which anyone can send without an account. */
const ContactMessage = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  category: z.enum(['usage', 'data', 'privacy', 'other']),
  message: z.string(),
  handledBy: z.uuid().nullable(),
  createdAt: z.coerce.date(),
  handledAt: z.coerce.date().nullable(),
});
export type ContactMessage = z.infer<typeof ContactMessage>;
export type ContactCategory = ContactMessage['category'];

export const sendContactMessage = (body: { name: string; email: string; category: ContactCategory; message: string; website: string }) =>
  send(null, '/contact', z.object({ received: z.boolean() }), body);
/** New messages (oldest first) and those handled in the last 30 days. */
export const listContactMessages = (token: string) => call(token, '/contact', z.object({ open: z.array(ContactMessage), handled: z.array(ContactMessage) }));
export const markContactHandled = (token: string, id: string) => send(token, `/contact/${encodeURIComponent(id)}/handled`, ContactMessage);

/** An official result-release date an admin recorded; students still waiting for those results are told on the day. */
const ResultRelease = z.object({
  id: z.uuid(),
  exam: z.enum(['spm', 'stpm', 'matriculation']),
  examYear: z.number(),
  releaseDate: z.string(),
  sourceUrl: z.string(),
  createdBy: z.uuid(),
  createdAt: z.coerce.date(),
  sentAt: z.coerce.date().nullable(),
  recipients: z.number().nullable(),
});
export type ResultRelease = z.infer<typeof ResultRelease>;
export type ResultExam = ResultRelease['exam'];

export const listResultReleases = (token: string) => call(token, '/result-releases', z.array(ResultRelease));
export const createResultRelease = (token: string, body: { exam: ResultExam; examYear: number; releaseDate: string; sourceUrl: string }) =>
  send(token, '/result-releases', ResultRelease, body);
export async function deleteResultRelease(token: string, id: string): Promise<void> {
  const res = await fetch(`${GATEWAY_URL}/api/engagement/result-releases/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const code = await res
      .json()
      .then((b: { code?: unknown }) => (typeof b.code === 'string' ? b.code : undefined))
      .catch(() => undefined);
    throw new EngagementError(res.status, code);
  }
}
