import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { formatExact, minorToText } from '@/utils/amount';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { splitExpenses, splitGroups, splitPeople } from './schema';

/** Expenses, groups and people, for the search across apps. */
export function splitSearchRows(): SearchRow[] {
  const db = getDb();
  const groups = db.select().from(splitGroups).all();
  const people = db.select().from(splitPeople).where(eq(splitPeople.isMe, false)).all();
  const groupNames = new Map(groups.map((group) => [group.id, group.name]));
  return [
    ...groups.map((group): SearchRow => ({
      id: group.id,
      title: group.name,
      detail: 'Group',
      date: '',
      href: { pathname: '/split/group', params: { id: group.id } },
      text: searchableText([group.name]),
    })),
    ...people.map((person): SearchRow => ({
      id: person.id,
      title: person.name,
      detail: 'Person',
      date: '',
      href: { pathname: '/split/person', params: { id: person.id } },
      text: searchableText([person.name]),
    })),
    ...db
      .select()
      .from(splitExpenses)
      .all()
      .map((expense): SearchRow => ({
        id: expense.id,
        title: expense.title,
        detail: formatExact(expense.amountMinor, expense.currency),
        date: expense.date,
        href: { pathname: '/split/expense', params: { groupId: expense.groupId, id: expense.id } },
        text: searchableText([
          expense.title,
          expense.note,
          expense.category,
          groupNames.get(expense.groupId),
          minorToText(expense.amountMinor),
          formatExact(expense.amountMinor, expense.currency),
        ]),
      })),
  ];
}
