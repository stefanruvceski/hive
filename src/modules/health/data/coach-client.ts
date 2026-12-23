// The only place that calls the Claude API, with the user's own key. Without a key the same message
// goes to the Claude app through the share sheet and the answer comes back by paste.
import { remote } from '@/lib/api';
import { readSecret } from '@/lib/secrets';

import { ServiceError } from './service-error';
import { cleanAnswer, coachInstructions, type CoachKind } from '../domain/coach';

const BASE = 'https://api.anthropic.com/v1';
/** Thinking counts too; the answer itself is short. */
const MAX_TOKENS = 16_000;

const headers = (key: string) => ({
  'Content-Type': 'application/json',
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
});

function check(status: number): void {
  if (status === 401 || status === 403) {
    throw new ServiceError('The coach’s key doesn’t work. Check it in Health settings.', true);
  }
  if (status === 429) throw new ServiceError('Too many questions at once. Try again in a minute.');
  if (status === 529 || status >= 500) {
    throw new ServiceError('The coach is busy right now. Try again in a few minutes.');
  }
  if (status < 200 || status > 299) {
    throw new ServiceError(`The coach didn’t take the question (${status}). Check your credit.`);
  }
}

export type CoachModel = { id: string; name: string };

/** The models the key can use, newest first. Asking also shows whether the key works. */
export async function fetchCoachModels(key?: string): Promise<CoachModel[]> {
  const secret = key?.trim() || (await readSecret('health.coach'));
  if (!secret) return [];
  const { status, text } = await remote(`${BASE}/models?limit=100`, { headers: headers(secret) });
  check(status);
  const { data } = JSON.parse(text) as { data?: { id: string; display_name?: string }[] };
  return (data ?? []).map((model) => ({ id: model.id, name: model.display_name ?? model.id }));
}

/** No model is written into the app: the newest Opus the key can use, unless the user chose one. */
export const pickModel = (models: readonly CoachModel[], chosen: string): string | null =>
  models.find((model) => model.id === chosen)?.id ??
  models.find((model) => model.id.includes('opus'))?.id ??
  models[0]?.id ??
  null;

export async function askCoach(kind: CoachKind, prompt: string, chosen: string): Promise<string> {
  const key = await readSecret('health.coach');
  if (!key) throw new ServiceError('Add a key for the coach in Health settings first.', true);
  const model = pickModel(await fetchCoachModels(key), chosen);
  if (!model) throw new ServiceError('This key can’t use any model.');
  const { status, text } = await remote(`${BASE}/messages`, {
    method: 'POST',
    timeoutMs: 180_000,
    headers: headers(key),
    body: JSON.stringify({
      model,
      max_tokens: MAX_TOKENS,
      system: coachInstructions[kind],
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  check(status);
  const answer = JSON.parse(text) as {
    stop_reason?: string;
    content?: { type: string; text?: string }[];
  };
  if (answer.stop_reason === 'refusal') {
    throw new ServiceError('The coach declined this one. Try again tomorrow.');
  }
  const said = (answer.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('\n');
  const clean = answer.stop_reason === 'max_tokens' ? null : cleanAnswer(said);
  if (!clean) throw new ServiceError('The coach’s answer didn’t arrive whole. Try again.');
  return clean;
}
