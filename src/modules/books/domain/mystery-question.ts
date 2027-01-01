// A new case from Claude: what it is asked, and how its answer is read. Pure; tested in
// mystery-question.test.ts. Claude gets the wish and never a name or a photo.
import { answerFormat, claudeMessage, readClaudeJson } from '@/utils/claude-answer';
import { type Json, object, objects, text } from '@/utils/json';

import { caseProblem, type MysteryCase, PLAYERS } from './mystery';
import { mysteryCases } from './mystery-cases';

export const mysteryInstructions =
  'You write short, funny murder mysteries for a group of friends who play them at a table with one e-reader that goes from hand to hand. Your cases are fair: whoever listens well can find the murderer.';

export function mysteryPrompt(wish: string): string {
  return [
    'Write one new case in Serbian, in the Latin alphabet, in natural and witty everyday language.',
    wish.trim() ? `What the group wants: ${wish.trim()}` : 'Surprise the group with the setting.',
    '',
    'HOW IT IS PLAYED',
    `${PLAYERS.min} to ${PLAYERS.max} friends play themselves. Each secretly reads one role. Role 1 is the murderer and may lie about everything. The others may hide their own secret but tell only the truth about others. Then the clues are read out one by one, and at the end everybody points at someone.`,
    '',
    'RULES FOR THE CASE',
    `- Exactly ${PLAYERS.max} roles and 3 clues. Roles 1 to ${PLAYERS.min} are always played, 5 and 6 only when there are enough people, so the case must be solvable without them.`,
    `- Write {1} to {${PLAYERS.max}} where the name of a player belongs; Hive puts the names in. Roles 1 to ${PLAYERS.min} may speak of {1} to {${PLAYERS.min}} only, role 5 also of {5}, role 6 also of {5}. Story, clues and solution name only {1} to {${PLAYERS.min}}, and story and clues should name nobody.`,
    '- A player can be anyone, and names can not be declined. So a name is always the subject, in the nominative, with a verb in the present tense ("{1} ulazi iz dvorišta"). Nothing may show whether a player is a man or a woman, also where you speak to them ("ti"): no past tense, no adjectives about them.',
    '- Each innocent role hides something embarrassing and harmless, and saw something they can tell only by giving that away. Give exact times and check that they fit together.',
    '- The first clue points at no one or at the wrong one, the second leaves two people, the third leaves only the murderer, and only together with what two witnesses know.',
    '- Nobody real, nothing cruel or sexual, no children as victims. The victim is invented and comically annoying.',
    '- Every text is at most 300 characters. The teaser gives nothing away.',
    '',
    ...answerFormat(
      mysteryCases.mile as unknown as Json,
      'This is a finished case as an example of the form, the tone and the length. Write another one.',
    ),
  ].join('\n');
}

/** For the Claude app, where there is no place for instructions of their own. */
export const mysteryMessage = (wish: string): string =>
  claudeMessage(mysteryInstructions, mysteryPrompt(wish));

export type ReadCase = { ok: true; case: MysteryCase } | { ok: false; message: string };

const texts = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).flatMap((one) => text(one)?.trim() ?? []);

export function readMystery(answer: string): ReadCase {
  const read = readClaudeJson(answer, 'There is no case in this answer. Copy all of it.');
  if (!read.ok) return read;
  const { json } = read;
  const found: MysteryCase = {
    title: texts(json['title'])[0] ?? '',
    teaser: texts(json['teaser'])[0] ?? '',
    story: texts(json['story']),
    roles: objects(json['roles']).map((role) => ({
      hides: texts(object(role)['hides'])[0] ?? '',
      knows: texts(role['knows']),
      says: texts(role['says'])[0] ?? '',
    })),
    clues: texts(json['clues']),
    solution: texts(json['solution']),
  };
  const isWhole = found.title !== '' && found.roles.every(({ hides, says }) => hides && says);
  return isWhole && caseProblem(found) === null
    ? { ok: true, case: found }
    : { ok: false, message: 'This case can’t be played: something in it is missing. Ask again.' };
}
