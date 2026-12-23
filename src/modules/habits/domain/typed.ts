// "stretch" or "todo call mom" typed into Search. Pure. Tested in typed.test.ts.
import { normalizeSearch } from '@/utils/search-text';

/** The title of a to-do asked for with "todo …" or "to-do …"; null for anything else. */
export function readTypedTodo(text: string): string | null {
  const title = /^\s*to-?do[\s:]+(.*\S)\s*$/i.exec(text)?.[1];
  return title ?? null;
}

const MIN_LETTERS = 3;

/** The habits still open that the words mean: every word starts a word of the name. */
export function matchOpenHabits<
  H extends { name: string; quit?: boolean | null; target?: number | null },
>(text: string, open: readonly H[]): H[] {
  const words = normalizeSearch(text).split(/\s+/).filter(Boolean);
  if (words.join('').length < MIN_LETTERS) return [];
  return open.filter((habit) => {
    // A habit to avoid, or one with an amount, is not done with one tap.
    if (habit.quit || habit.target) return false;
    const name = normalizeSearch(habit.name).split(/\s+/);
    return words.every((word) => name.some((part) => part.startsWith(word)));
  });
}
