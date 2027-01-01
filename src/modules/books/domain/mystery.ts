// A murder mystery for an e-reader that goes round the table: the people at the table are the suspects.
// Pure; tested in mystery.test.ts. Everything in the book is in Serbian (ADR 0017).
//
// A case names nobody. `{1}` to `{6}` are roles, and who plays which is drawn when the book is made, so
// whoever makes it can play too. Role 1 is the murderer.
import { escapeXml } from '@/utils/escape-xml';

export type MysteryRole = {
  /** An embarrassing secret, or for role 1 the murder: the reason not to tell everything. */
  hides: string;
  /** What this person saw: true, and worth something only together with what others saw. */
  knows: readonly string[];
  /** What to say when asked. */
  says: string;
};

export type MysteryCase = {
  title: string;
  /** One line for the phone; it gives nothing away. */
  teaser: string;
  /** Read out loud at the start. */
  story: readonly string[];
  roles: readonly MysteryRole[];
  /** Opened one by one; the last one leaves a single person. */
  clues: readonly string[];
  solution: readonly string[];
};

export const PLAYERS = { min: 4, max: 6 } as const;

/** Numbers from 0 to 1, like Math.random. */
type Roll = () => number;

/** Who plays which role: the player at each role's place, drawn by lot. */
export function drawRoles(players: number, roll: Roll): number[] {
  const order = Array.from({ length: players }, (_, index) => index);
  for (let last = players - 1; last > 0; last -= 1) {
    const other = Math.floor(roll() * (last + 1));
    [order[last], order[other]] = [order[other] ?? other, order[last] ?? last];
  }
  return order;
}

/** One chapter, which every reader starts on a new page. */
export type MysteryPage = {
  /** For the table of contents, where it must not give anything away. */
  title: string | null;
  body: string;
  /** The player whose photo is above the text. */
  face?: number;
};

export type MysteryBook = {
  /** Up to where the face of the murderer comes out of the fog. */
  before: MysteryPage[];
  murderer: number;
  after: MysteryPage;
};

const p = (text: string) => `<p>${escapeXml(text)}</p>`;
const bold = (text: string) => `<p><b>${escapeXml(text)}</b></p>`;
const h = (text: string) => `<h1>${escapeXml(text)}</h1>`;
const list = (items: readonly string[], kind: 'ol' | 'ul') =>
  `<${kind}>${items.map((item) => `<li>${escapeXml(item)}</li>`).join('')}</${kind}>`;

const RULES = [
  'Čitač ide od ruke do ruke. Svako čita samo svoju tajnu, a niko ne lista unapred.',
  'Jedna osoba je ubica. Ubica sme da laže o svemu.',
  'Svi ostali smeju da kriju svoju tajnu. O drugima govore samo istinu.',
  'Posle toga zajedno otvarate tragove, jedan po jedan, i ispitujete jedni druge.',
  'Na kraju svi u isto vreme pokažu na ubicu.',
];

/** `order` is from `drawRoles`; `names` are the players as they sit. */
export function mysteryBook(
  { title, story, roles, clues, solution }: MysteryCase,
  names: readonly string[],
  order: readonly number[],
): MysteryBook {
  const nameOf = (role: number) => names[order[role] ?? -1] ?? '?';
  const fill = (text: string) =>
    text.replace(/\{(\d)\}/g, (_, role: string) => nameOf(Number(role) - 1));
  const before: MysteryPage[] = [
    { title, body: h(title) + story.map((text) => p(text)).join('') },
    { title: 'Kako se igra', body: h('Kako se igra') + list(RULES, 'ol') },
  ];
  names.forEach((name, player) => {
    const at = order.indexOf(player);
    const role = roles[at];
    if (!role) return;
    before.push(
      {
        // The first one is in the contents: later the book is opened at the clues.
        title: player === 0 ? 'Tajne' : null,
        face: player,
        body:
          h(name) + p('Sledeća strana je samo za tebe. Okreni je kad niko drugi ne vidi ekran.'),
      },
      {
        title: null,
        body: [
          h(at === 0 ? 'Ti si ubica.' : 'Ti nisi ubica.'),
          bold('Šta kriješ'),
          p(fill(role.hides)),
          bold('Šta znaš'),
          list(role.knows.map(fill), 'ul'),
          bold('Ako te pitaju'),
          p(fill(role.says)),
        ].join(''),
      },
      {
        title: null,
        // Between two secrets, for a button that is pressed once too often.
        body:
          h('Gotovo') +
          p(
            player === names.length - 1
              ? 'Spusti čitač na sto. Od sada svi čitaju zajedno.'
              : `Okreni stranu i predaj čitač dalje. Na redu je ${names[player + 1] ?? ''}.`,
          ),
      },
    );
  });
  before.push({
    title: 'Istraga',
    body:
      h('Istraga') +
      p('Neka svako redom kaže gde je bio tog dana i šta je radio. Onda pitajte šta god hoćete.') +
      p('Kad razgovor stane, okrenite stranu i pročitajte prvi trag naglas.'),
  });
  clues.forEach((clue, index) => {
    const name = `Trag ${index + 1}`;
    const isLast = index === clues.length - 1;
    before.push({
      title: name,
      body:
        h(name) +
        p(fill(clue)) +
        p(
          isLast
            ? 'Ovo je poslednji trag. Kad ste spremni, okrenite stranu i glasajte.'
            : 'Pričajte bar tri minuta. Sledeća strana je novi trag.',
        ),
    });
  });
  before.push(
    {
      title: 'Glasanje',
      body:
        h('Glasanje') +
        p('Na tri, svako pokaže prstom na jednu osobu. Ko dobije najviše prstiju, optužen je.') +
        p('Tek onda okrenite stranu.'),
    },
    {
      title: null,
      body: h('Ubica je…') + p('Okrećite polako, stranu po stranu, i gledajte ko izlazi iz magle.'),
    },
  );
  return {
    before,
    murderer: order[0] ?? 0,
    after: {
      title: null,
      body:
        h(nameOf(0)) +
        solution.map((text) => p(fill(text))).join('') +
        p(`Ako ste pokazali na pravu osobu, pobedili ste. Ako niste, pobeđuje ${nameOf(0)}.`),
    },
  };
}

/** The roles a text may speak of: the first four are always played, a later one only by itself. */
const isKnown = (text: string, highest: number) =>
  [...text.matchAll(/\{([^}]*)\}/g)].every(([, role]) => {
    const number = Number(role);
    return Number.isInteger(number) && number >= 1 && number <= highest;
  });

/** Longest text of one place in a case: a secret has to fit on a page of a small reader. */
const MAX_TEXT = 320;

/** What makes a case unplayable, or null: also for the ones Claude writes. */
export function caseProblem(one: MysteryCase): string | null {
  const shared = [one.title, one.teaser, ...one.story, ...one.clues, ...one.solution];
  const secrets = one.roles.map(({ hides, knows, says }) => [hides, ...knows, says]);
  if (one.roles.length < PLAYERS.max) return 'a role is missing';
  if (one.clues.length < 2 || one.clues.length > 5) return 'the number of clues';
  if (one.story.length === 0 || one.solution.length === 0) return 'the story has no end';
  if (one.roles.some(({ knows }) => knows.length === 0)) return 'somebody knows nothing';
  if ([...shared, ...secrets.flat()].some((text) => text.length > MAX_TEXT)) return 'too long';
  if (!shared.every((text) => isKnown(text, PLAYERS.min))) return 'an unknown role';
  const isPlayable = secrets.every((texts, index) =>
    texts.every((text) => isKnown(text, Math.max(PLAYERS.min, index + 1))),
  );
  if (!isPlayable) return 'a role that may not be played';
  return one.solution.join(' ').includes('{1}') ? null : 'nobody did it';
}
