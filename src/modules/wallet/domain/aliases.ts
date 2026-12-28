// Merging by hand: keys that are one product or one shop, with an optional chosen name. Ported from
// hive-poc Aliases.kt (pure, tested in aliases.test.ts).

export type AliasGroup = { keys: string[]; name: string | null };

export const groupOf = (groups: readonly AliasGroup[], key: string): AliasGroup | undefined =>
  groups.find((g) => g.keys.includes(key));

/** The key everything merged with `key` is filed under. */
export const canonical = (groups: readonly AliasGroup[], key: string): string =>
  groupOf(groups, key)?.keys[0] ?? key;

/** Every key to its group, for looking up thousands of keys against the same groups. */
export function groupIndex(groups: readonly AliasGroup[]): ReadonlyMap<string, AliasGroup> {
  const index = new Map<string, AliasGroup>();
  // The first group wins, as in `groupOf`.
  for (const g of groups) for (const key of g.keys) if (!index.has(key)) index.set(key, g);
  return index;
}

/** `b` (and everything merged with it) joins `a`; `a`'s name and key stay. */
export function merge(groups: readonly AliasGroup[], a: string, b: string): AliasGroup[] {
  const ga = groupOf(groups, a);
  const gb = groupOf(groups, b);
  if (ga && ga === gb) return [...groups];
  const keys = [...new Set([...(ga?.keys ?? [a]), ...(gb?.keys ?? [b])])];
  return [
    ...groups.filter((g) => g !== ga && g !== gb),
    { keys, name: ga?.name ?? gb?.name ?? null },
  ];
}

/** Sets (or clears, with a blank name) the name shown for `key`'s group. */
export function rename(
  groups: readonly AliasGroup[],
  key: string,
  name: string | null,
): AliasGroup[] {
  const n = name?.trim() || null;
  const g = groupOf(groups, key);
  if (!g) return n === null ? [...groups] : [...groups, { keys: [key], name: n }];
  return groups
    .map((it) => (it === g ? { ...it, name: n } : it))
    .filter((it) => it.keys.length > 1 || it.name !== null);
}

/** Splits `key`'s group back into separate keys (a chosen name is dropped with it). */
export function unmerge(groups: readonly AliasGroup[], key: string): AliasGroup[] {
  const g = groupOf(groups, key);
  return g ? groups.filter((it) => it !== g) : [...groups];
}

/** Names many products at once: the later `keys` of each join its first one. */
export const applyNames = (
  groups: readonly AliasGroup[],
  names: readonly { keys: readonly string[]; name: string }[],
): AliasGroup[] =>
  names.reduce<AliasGroup[]>(
    (all, { keys: [first, ...others], name }) =>
      first === undefined
        ? all
        : rename(
            others.reduce((joined, key) => merge(joined, first, key), all),
            first,
            name,
          ),
    [...groups],
  );

/**
 * Undo of `applyNames`: what holds one of `keys` is again as it was `before`. Everything else keeps
 * what was changed since, and a spelling filed there meanwhile stays there.
 */
export function putBack(
  groups: readonly AliasGroup[],
  keys: readonly string[],
  before: readonly AliasGroup[],
): AliasGroup[] {
  const named = new Set(keys);
  const undone = groups.filter((group) => group.keys.some((key) => named.has(key)));
  const kept = groups.filter((group) => !undone.includes(group));
  const taken = new Set(kept.flatMap((group) => group.keys));
  const touched = new Set([...keys, ...undone.flatMap((group) => group.keys)]);
  const restored = before
    .filter((group) => group.keys.some((key) => touched.has(key)))
    .map((group) => ({ ...group, keys: group.keys.filter((key) => !taken.has(key)) }))
    .filter((group) => group.keys.length > (group.name === null ? 1 : 0));
  return [...kept, ...restored];
}

/** The order-free id of two keys that were marked "not the same". */
export const pair = (a: string, b: string): string => [a, b].sort().join('|');

/** A stored alias row (see `walletProductAliases`). */
export type AliasRow = { key: string; groupId: string; position: number; name: string | null };

/** Rows → groups, keys in `position` order. */
export function groupsFromRows(rows: readonly AliasRow[]): AliasGroup[] {
  const byGroup = new Map<string, AliasRow[]>();
  for (const row of rows) {
    const list = byGroup.get(row.groupId);
    if (list) list.push(row);
    else byGroup.set(row.groupId, [row]);
  }
  return [...byGroup.values()].map((rs) => {
    const sorted = [...rs].sort((a, b) => a.position - b.position);
    return { keys: sorted.map((r) => r.key), name: sorted[0]?.name ?? null };
  });
}

/** Groups → rows; `newId` names each group. */
export const rowsFromGroups = (groups: readonly AliasGroup[], newId: () => string): AliasRow[] =>
  groups.flatMap((g) => {
    const groupId = newId();
    return g.keys.map((key, position) => ({ key, groupId, position, name: g.name }));
  });
