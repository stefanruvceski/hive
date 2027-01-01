// Hands a book one app made (Health's workout) to Books, which puts it on the shelf and sends it to the
// reader. Modules never import each other and a route carries only text, so where the file is waits here,
// in memory only, and the route has its id: an address in a route could point anywhere. Tested in
// made-book.test.ts.

let last: { id: string; uri: string } | null = null;
let count = 0;

/** Keeps the file's address for the screen opened next; returns the id to put in its route. */
export function handOverBook(uri: string): string {
  count += 1;
  last = { id: `made-${count}`, uri };
  return last.id;
}

/** The file with this id; null when another replaced it, or Hive was started again since. */
export const handedOverBook = (id: string): string | null => (last?.id === id ? last.uri : null);

/** Whether this id is of a book Hive made, and not of files another app shared. */
export const isMadeBook = (id: string): boolean => /^made-\d+$/.test(id);
