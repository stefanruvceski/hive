// Pure Split logic: finding the same person twice, and who can be removed. Tested in people.test.ts.

import { normalizeSearch } from '@/utils/search-text';

import type { ExpenseLike } from './splits';
import { isOpenEqual, peopleOn } from './splits';

type PersonLike = { id: string; name: string; isMe: boolean };

/** Names by person id, "You" for the phone's owner. */
export function namesOf(people: readonly PersonLike[]): (id: string) => string {
  const names = new Map(people.map((p) => [p.id, p.isMe ? 'You' : p.name]));
  return (id) => names.get(id) ?? '?';
}

/** Someone already called `name` ("ana" finds "Ana"), other than you; undefined when nobody is. */
export function sameName<T extends PersonLike>(people: readonly T[], name: string): T | undefined {
  const wanted = normalizeSearch(name);
  return wanted === ''
    ? undefined
    : people.find((p) => !p.isMe && normalizeSearch(p.name) === wanted);
}

type Rows = {
  expenses: readonly (ExpenseLike & { groupId: string })[];
  payments: readonly { groupId: string; fromId: string; toId: string }[];
};

/** Everyone a group's expenses and settle-ups name: taking them out would lose part of a balance. */
export function peopleUsedIn(
  group: { id: string; members: readonly string[] },
  { expenses, payments }: Rows,
): Set<string> {
  const used = new Set<string>();
  for (const e of expenses) {
    if (e.groupId !== group.id) continue;
    for (const id of peopleOn(e)) used.add(id);
    // Split among "everyone": every member has a share in it.
    if (isOpenEqual(e)) for (const id of group.members) used.add(id);
  }
  for (const p of payments) {
    if (p.groupId === group.id) used.add(p.fromId).add(p.toId);
  }
  return used;
}

type GroupLike = { id: string; name: string; members: readonly string[] };

/** The groups a person is in or has rows in. */
export const groupsOf = <G extends GroupLike>(
  personId: string,
  groups: readonly G[],
  rows: Rows,
): G[] => groups.filter((g) => g.members.includes(personId) || peopleUsedIn(g, rows).has(personId));

/**
 * People `personId` can be merged with: those who share no group with them. In one group the two
 * would have to become one part of the same expense, which would change who owes what.
 */
export function mergeOptions<T extends PersonLike>(
  personId: string,
  people: readonly T[],
  groups: readonly GroupLike[],
  rows: Rows,
): T[] {
  const taken = new Set(
    groupsOf(personId, groups, rows).flatMap((g) => [...g.members, ...peopleUsedIn(g, rows)]),
  );
  return people.filter((p) => !p.isMe && p.id !== personId && !taken.has(p.id));
}
