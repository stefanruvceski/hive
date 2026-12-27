/** The keys of a fixed table, with their type: `Object.keys` only knows they are text. */
export const keysOf = <T extends object>(table: T): (keyof T)[] =>
  Object.keys(table).filter((key): key is Extract<keyof T, string> => Object.hasOwn(table, key));
