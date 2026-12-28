// A question for the Claude app and its answer, which comes back by paste. Pure. The JSON is only
// read here: the app that asked looks at every value in it before anything is shown or saved.
import { isObject, type Json } from './json';

/** The longest answer Hive reads, in characters; the field it is pasted into takes no more. */
export const ANSWER_MAX_LENGTH = 40_000;

/** Everything in one message: what Claude is and the question. */
export const claudeMessage = (instructions: string, prompt: string): string =>
  `${instructions}\n\n${prompt}`;

/** The last lines of a question: an example of the answer, and a word about what goes in it. */
export const answerFormat = (example: Json, note: string): string[] => [
  'ANSWER FORMAT',
  `Answer with one JSON code block and nothing else. ${note}`,
  '```json',
  JSON.stringify(example),
  '```',
];

/** The JSON of an answer, also with words around it or quotes a chat made curly. */
function jsonIn(answer: string): unknown {
  const from = answer.indexOf('{');
  const to = answer.lastIndexOf('}');
  if (from < 0 || to < from) return null;
  const found = answer.slice(from, to + 1).replace(/\u00a0/g, ' ');
  const tidy = found.replace(/[“”„]/g, '"').replace(/,\s*([}\]])/g, '$1');
  for (const candidate of [found, tidy]) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // The next one, or no answer at all.
    }
  }
  return null;
}

export type ClaudeJson = { ok: true; json: Json } | { ok: false; message: string };

/** What a pasted answer holds, or what to do about it; `nothing` is said when it has no JSON. */
export function readClaudeJson(answer: string, nothing: string): ClaudeJson {
  const json = jsonIn(answer);
  if (isObject(json)) return { ok: true, json };
  if (!answer.includes('{')) return { ok: false, message: nothing };
  return {
    ok: false,
    message:
      answer.length >= ANSWER_MAX_LENGTH
        ? 'The answer is too long for Hive. Ask Claude for a shorter one.'
        : 'The answer is not whole. Copy all of it from Claude, to the last line.',
  };
}
