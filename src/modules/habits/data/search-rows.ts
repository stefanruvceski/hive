import { isNull } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { habitsHabits, habitsTodos } from './schema';

/** Habits (not archived) and to-dos, for the search across apps. */
export function habitsSearchRows(): SearchRow[] {
  const db = getDb();
  const habits = db.select().from(habitsHabits).where(isNull(habitsHabits.archivedAt)).all();
  const todos = db.select().from(habitsTodos).all();
  return [
    ...habits.map((habit): SearchRow => ({
      id: habit.id,
      title: `${habit.emoji} ${habit.name}`.trim(),
      detail: 'Habit',
      date: '',
      href: { pathname: '/habits/details/[id]', params: { id: habit.id } },
      text: searchableText([habit.name]),
    })),
    ...todos.map((todo): SearchRow => ({
      id: todo.id,
      title: todo.title,
      detail: todo.done ? 'To-do, done' : 'To-do',
      date: todo.date,
      href: '/habits',
      text: searchableText([todo.title]),
    })),
  ];
}
