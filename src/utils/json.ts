// Reading answers from outside: everything is `unknown` until one of these has looked at it.
export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An empty one for anything that is not an object. */
export const object = (value: unknown): Json => (isObject(value) ? value : {});

/** The objects of a list; anything else in it, or no list at all, is left out. */
export const objects = (value: unknown): Json[] =>
  Array.isArray(value) ? value.filter(isObject) : [];

export const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Null for an empty text too. */
export const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;
