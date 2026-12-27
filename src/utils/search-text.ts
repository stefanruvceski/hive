// Search text the way people type in Serbia: either script, with or without č/ć/š/ž/đ. Pure;
// tested in search-text.test.ts.

const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  ђ: 'dj',
  е: 'e',
  ж: 'z',
  з: 'z',
  и: 'i',
  ј: 'j',
  к: 'k',
  л: 'l',
  љ: 'lj',
  м: 'm',
  н: 'n',
  њ: 'nj',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  ћ: 'c',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'c',
  џ: 'dz',
  ш: 's',
};

/** Letters `normalizeSearch` has to look at; most text (and every number) has none. */
const OTHER_THAN_ASCII = /[^\u0000-\u007f]/;
const CYRILLIC_LETTERS = /[\u0400-\u04ff]/g;

/**
 * Lower case, Cyrillic in Latin letters and the diacritics folded ("Ћевапи", "ćevapi" and
 * "cevapi" all give "cevapi"; "đ" gives "dj"), so a query matches whatever the data uses.
 */
export function normalizeSearch(text: string): string {
  const lower = text.toLowerCase();
  // Search runs this over the whole history: plain text is done here.
  if (!OTHER_THAN_ASCII.test(lower)) return lower.trim();
  return lower
    .replace(CYRILLIC_LETTERS, (c) => CYRILLIC[c] ?? c)
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}
