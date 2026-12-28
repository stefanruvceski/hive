import { ANSWER_MAX_LENGTH, answerFormat, claudeMessage, readClaudeJson } from './claude-answer';

const nothing = 'There are no names in this answer.';
const read = (answer: string) => readClaudeJson(answer, nothing);

describe('the question', () => {
  it('starts with what Claude is, and ends with an answer the app itself can read', () => {
    const example = { why: '…', names: [{ name: 'Milk', from: ['MLEKO 1L'] }] };
    const message = claudeMessage(
      'You name things.',
      ['MY LIST', ...answerFormat(example, '"why" is short.')].join('\n'),
    );
    expect(message).toMatch(/^You name things\.\n\nMY LIST\nANSWER FORMAT\n/);
    expect(message).toContain('nothing else. "why" is short.');
    expect(read(message.slice(message.indexOf('```json')))).toEqual({ ok: true, json: example });
  });
});

describe('the answer', () => {
  const json = { names: [{ name: 'Milk “fresh”', from: ['MLEKO 1L'] }] };

  it.each([
    ['alone', JSON.stringify(json)],
    ['over many lines', JSON.stringify(json, null, 2)],
    [
      'in a code block, with words around it',
      `Sure!\n\`\`\`json\n${JSON.stringify(json)}\n\`\`\`\nBye`,
    ],
  ])('is read %s, its own quotes untouched', (_, answer) => {
    expect(read(answer)).toEqual({ ok: true, json });
  });

  it('is read after a chat made it pretty: curly quotes, hard spaces, a comma too many', () => {
    expect(read('Evo: {“names”:\u00a0[{„name”: “Milk”,},],}')).toEqual({
      ok: true,
      json: { names: [{ name: 'Milk' }] },
    });
  });

  it('says what to copy when there is no answer in it, or half of one', () => {
    expect(read('Sure, I can help!')).toEqual({ ok: false, message: nothing });
    expect(read('[1, 2]')).toEqual({ ok: false, message: nothing });
    const whole = JSON.stringify(json);
    expect(read(whole.slice(0, -4))).toMatchObject({
      ok: false,
      message: expect.stringContaining('not whole'),
    });
  });

  it('blames the length, not the copying, when the field cut it', () => {
    const long = JSON.stringify({ names: Array.from({ length: 4000 }, () => ({ name: 'Milk' })) });
    expect(long.length).toBeGreaterThan(ANSWER_MAX_LENGTH);
    expect(read(long.slice(0, ANSWER_MAX_LENGTH))).toMatchObject({
      ok: false,
      message: expect.stringContaining('too long'),
    });
  });
});
