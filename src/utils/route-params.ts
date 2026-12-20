// Route params come from deep links and are untrusted: a key can be missing, repeated
// (`?id=a&id=b` gives an array) or absurdly long. Pure; tested in route-params.test.ts.

/** Longer than any id or key the app makes. */
export const MAX_PARAM_LENGTH = 200;

/** The param as one string: the first of a repeated one; undefined when missing, empty or too long. */
export function firstParam(value: unknown): string | undefined {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof first !== 'string' || first === '' || first.length > MAX_PARAM_LENGTH)
    return undefined;
  return first;
}
