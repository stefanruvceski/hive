// "feed 2" typed into Search. Pure.

/** The portions asked for: 1 for "feed" alone, null when the words mean something else. */
export function readTypedFeed(typed: string): number | null {
  const match = /^feed(?: (?:the )?cat)?(?: (\d{1,2}))?(?: portions?)?$/i.exec(
    typed.trim().replace(/\s+/g, ' '),
  );
  if (!match) return null;
  const portions = match[1] === undefined ? 1 : Number(match[1]);
  return portions >= 1 ? portions : null;
}
