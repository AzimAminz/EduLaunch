'use server';

import { z } from 'zod';
import { getAccessToken } from '../supabase/server';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

const Source = z.object({ n: z.number().int(), kind: z.enum(['programme', 'institution', 'career']), title: z.string(), url: z.string(), officialUrl: z.string().nullable() });
const Answer = z.object({
  status: z.enum(['answered', 'ungrounded', 'no_sources', 'unavailable', 'busy', 'eligibility', 'off_topic', 'blocked', 'personal_data', 'self_harm', 'greeting', 'thanks', 'about', 'recommend']),
  answer: z.string().nullable().optional(),
  sources: z.array(Source).max(10).optional(),
});

export type AskSource = z.infer<typeof Source>;
export type AskResult =
  | { status: 'answered'; answer: string; sources: AskSource[] }
  | { status: 'unavailable' | 'eligibility'; sources: AskSource[] }
  | { status: Exclude<z.infer<typeof Answer>['status'], 'answered' | 'unavailable' | 'eligibility'> | 'error' };

/**
 * Asks EduLaunch's assistant. The answer is written by a free model on our own server from published programmes and
 * careers only, and every answer cites them; only the questions in this chat are sent, never the student's profile or
 * results. `earlier` is the student's previous questions (not the answers), so follow-ups make sense.
 */
export async function askQuestion(question: string, lang: 'ms' | 'en', earlier: string[] = []): Promise<AskResult> {
  const text = question.trim().slice(0, 400);
  if (text.length < 3) return { status: 'error' };
  const token = await getAccessToken();
  if (!token) return { status: 'error' };
  try {
    const res = await fetch(`${GATEWAY_URL}/api/content/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ question: text, lang, earlier: earlier.slice(-3).map((q) => q.slice(0, 400)) }),
      cache: 'no-store',
    });
    if (res.status === 429) return { status: 'busy' };
    if (!res.ok) return { status: 'error' };
    const parsed = Answer.safeParse(await res.json().catch(() => null));
    if (!parsed.success) return { status: 'error' };
    const { status, answer, sources = [] } = parsed.data;
    if (status === 'answered' && answer) return { status, answer, sources };
    if (status === 'unavailable' || status === 'eligibility') return { status, sources };
    return { status: status === 'answered' ? 'ungrounded' : status };
  } catch {
    return { status: 'error' };
  }
}
