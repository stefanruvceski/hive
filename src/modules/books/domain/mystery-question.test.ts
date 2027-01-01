import { mysteryCases } from './mystery-cases';
import { mysteryMessage, mysteryPrompt, readMystery } from './mystery-question';

const { lift } = mysteryCases;
const answer = (json: unknown) => `Evo slučaja:\n\`\`\`json\n${JSON.stringify(json)}\n\`\`\``;

it('asks with the wish, and shows what an answer looks like', () => {
  const prompt = mysteryPrompt('  Kampovanje na Tari ');
  expect(prompt).toContain('What the group wants: Kampovanje na Tari');
  expect(mysteryPrompt(' ')).toContain('Surprise the group');
  // The example in the question is itself an answer Hive takes.
  expect(readMystery(prompt.slice(prompt.indexOf('```json')))).toMatchObject({
    ok: true,
    case: { title: mysteryCases.mile.title },
  });
  expect(mysteryMessage('')).toContain('You write short, funny murder mysteries');
});

it('reads a case, also when one text is not in a list', () => {
  const [first, ...others] = lift.roles;
  const loose = { ...lift, roles: [{ ...first, knows: first?.knows[0] }, ...others], extra: 1 };
  const read = readMystery(answer(loose));
  expect(read).toMatchObject({ ok: true, case: { title: 'Lift ne radi', clues: lift.clues } });
  expect(read.ok && read.case.roles[0]?.knows).toEqual([first?.knows[0]]);
});

it.each([
  ['no case at all', 'Izvini, ne mogu.', /no case in this answer/],
  ['half of one', answer(lift).slice(0, 400), /not whole/],
  ['a role without a secret', answer({ ...lift, roles: [{}, {}, {}, {}, {}, {}] }), /missing/],
  ['nothing in it', answer({}), /missing/],
  ['no title', answer({ ...lift, title: 7 }), /missing/],
])('refuses %s', (_name, text, message) => {
  expect(readMystery(text)).toEqual({ ok: false, message: expect.stringMatching(message) });
});
