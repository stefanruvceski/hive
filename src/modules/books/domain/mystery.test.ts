import { caseProblem, drawRoles, mysteryBook, type MysteryCase } from './mystery';
import { mysteryCases } from './mystery-cases';

const names = ['Ana', 'Marko <3', 'Mila', 'Jovan', 'Iva', 'Petar'];
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ');
const cases = Object.entries(mysteryCases);

describe('drawing the roles', () => {
  it('gives everybody exactly one', () => {
    for (const roll of [() => 0, () => 0.5, () => 0.999]) {
      expect([...drawRoles(5, roll)].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('can make anyone the murderer', () => {
    const murderers = new Set(Array.from({ length: 200 }, () => drawRoles(4, Math.random)[0]));
    expect(murderers.size).toBe(4);
  });
});

describe('the book', () => {
  // Jovan did it; the others follow as they sit.
  const order = [3, 0, 1, 2];
  const four = names.slice(0, 4);
  const book = mysteryBook(mysteryCases.mile, four, order);
  const secretOf = (name: string) => {
    const at = book.before.findIndex(({ body }) => plain(body).trim().startsWith(name));
    return [book.before[at], book.before[at + 1], book.before[at + 2]].map((page) =>
      plain(page?.body ?? ''),
    );
  };

  it('tells only the murderer who did it', () => {
    expect(secretOf('Jovan')[1]).toContain('Ti si ubica.');
    for (const name of ['Ana', 'Marko', 'Mila']) {
      expect(secretOf(name)[1]).toContain('Ti nisi ubica.');
    }
    expect(book.murderer).toBe(3);
    expect(book.after.body).toContain('<h1>Jovan</h1>');
  });

  it('goes round in the order people sit, with a safe page between two secrets', () => {
    expect(book.before.flatMap(({ face }) => face ?? [])).toEqual([0, 1, 2, 3]);
    expect(secretOf('Ana')[2]).toContain('Na redu je Marko &lt;3.');
    expect(secretOf('Jovan')[2]).toContain('Spusti čitač na sto.');
    // What Mila knows is about the others, by name.
    expect(secretOf('Mila')[1]).toContain('dnevnoj sobi');
  });

  it('gives nothing away in the contents', () => {
    const contents = book.before.flatMap(({ title }) => title ?? []);
    expect(contents).toEqual([
      'Ko je ubio ujaka Mileta?',
      'Kako se igra',
      'Tajne',
      'Istraga',
      'Trag 1',
      'Trag 2',
      'Trag 3',
      'Glasanje',
    ]);
    expect(book.after.title).toBeNull();
  });
});

describe.each(cases)('the case %s', (_id, one: MysteryCase) => {
  it('can be played', () => {
    expect(caseProblem(one)).toBeNull();
  });

  it.each([4, 5, 6])('has a name everywhere for %i people', (count) => {
    const { before, after } = mysteryBook(
      one,
      names.slice(0, count),
      drawRoles(count, () => 0.3),
    );
    expect(before).toHaveLength(2 + 3 * count + 1 + one.clues.length + 2);
    for (const { body } of [...before, after]) {
      expect(body).not.toMatch(/[{}?]\.?<\/p>|\{/);
    }
  });
});

describe('a case that can not be played', () => {
  const good: MysteryCase = mysteryCases.lift;
  const roles = (index: number, over: object) =>
    good.roles.map((role, at) => (at === index ? { ...role, ...over } : role));
  it.each([
    ['a role is missing', { roles: good.roles.slice(0, 5) }],
    ['the number of clues', { clues: ['Samo jedan.'] }],
    ['the story has no end', { solution: [] }],
    ['somebody knows nothing', { roles: roles(2, { knows: [] }) }],
    ['too long', { story: ['a'.repeat(321)] }],
    ['an unknown role', { clues: ['{5} ulazi.', 'b'] }],
    ['an unknown role', { story: ['{ime} ulazi.'] }],
    ['a role that may not be played', { roles: roles(1, { says: '{6} zna.' }) }],
    ['nobody did it', { solution: ['Ne zna se.'] }],
  ])('%s', (problem, over) => {
    expect(caseProblem({ ...good, ...over })).toBe(problem);
  });
});
