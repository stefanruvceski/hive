// Pure planning of the Habits reminders: no React, no notifications API. Tested in
// reminders.test.ts. One reminder per part of the day, listing what is still waiting then, plus one
// for each habit with its own time.

import { addDays, isDue, scheduleOf } from './schedule';
import type { ScheduleType, TimeOfDay } from '../data/schema';

/** The parts of the day that can have a reminder; Anytime joins the last one of the day. */
export const reminderParts = ['morning', 'afternoon', 'evening'] as const;
export type ReminderPart = (typeof reminderParts)[number];

export type ReminderSetting = {
  timeOfDay: ReminderPart;
  enabled: boolean;
  hour: number;
  minute: number;
};

export const defaultReminders: readonly ReminderSetting[] = [
  { timeOfDay: 'morning', enabled: false, hour: 8, minute: 0 },
  { timeOfDay: 'afternoon', enabled: false, hour: 14, minute: 0 },
  { timeOfDay: 'evening', enabled: false, hour: 19, minute: 0 },
];

/** How many days ahead reminders say what is waiting; they are renewed whenever the app opens. */
export const reminderDays = 14;
/** After those, a plain daily nudge until this day, so reminders do not go silent. */
export const fallbackDays = 30;
/**
 * iOS keeps the soonest 64 pending notifications of an app and drops the rest; some of those are
 * for the other apps in Hive.
 */
export const maxReminders = 50;
const listLimit = 3;
const stepMinutes = 15;

const greetings: Record<ReminderPart, { title: string; when: string }> = {
  morning: { title: 'Good morning ☀️', when: 'This morning' },
  afternoon: { title: 'Good afternoon 🌤️', when: 'This afternoon' },
  evening: { title: 'Good evening 🌙', when: 'This evening' },
};

/** "Run", "Run and Read", "Run, Read and Stretch", "Run, Read, Stretch and 3 more". */
function naturalList(names: readonly string[]): string {
  if (names.length <= listLimit) {
    return names.length < 2
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  return `${names.slice(0, listLimit).join(', ')} and ${names.length - listLimit} more`;
}

export function reminderMessage(
  part: ReminderPart,
  names: readonly string[],
  /** Habits to quit: not something "waiting". */
  avoid: readonly string[] = [],
) {
  const { title, when } = greetings[part];
  if (names.length === 0) return { title, body: `${when}: keep avoiding ${naturalList(avoid)}.` };
  const waiting = `${when} you have ${naturalList(names)} waiting.`;
  return {
    title,
    body: avoid.length === 0 ? waiting : `${waiting} Keep avoiding ${naturalList(avoid)}.`,
  };
}

export const formatTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

/** A stored `HH:MM`; null for anything else. */
export function parseTime(
  text: string | null | undefined,
): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text ?? '');
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** Moves a time by `steps` quarters of an hour, stopping at the ends of the day. */
export function shiftTime(time: { hour: number; minute: number }, steps: number) {
  const total = Math.min(
    24 * 60 - stepMinutes,
    Math.max(0, time.hour * 60 + time.minute + steps * stepMinutes),
  );
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

type PlanHabit = {
  id: string;
  name: string;
  timeOfDay: TimeOfDay;
  scheduleType: ScheduleType;
  scheduleDays: string | null;
  scheduleTimes: number | null;
  emoji?: string;
  quit?: boolean | null;
  /** `HH:MM`, the habit's own reminder. */
  reminderTime?: string | null;
};
type PlanTodo = { id: string; title: string; date: string; timeOfDay: TimeOfDay; done: boolean };

/** What a Habits reminder carries, so a tap on it can be told apart from any other notification. */
export const reminderData = { kind: 'habits-reminder' } as const;

export const isReminderData = (data: unknown): boolean =>
  typeof data === 'object' && data !== null && 'kind' in data && data.kind === reminderData.kind;

export type PlannedReminder = { id: string; at: Date; title: string; body: string };

/** A local ISO date and a time of day, as a moment. */
function momentOf(date: string, hour: number, minute: number): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

type PlanInput = {
  settings: readonly ReminderSetting[];
  habits: readonly PlanHabit[];
  todos: readonly PlanTodo[];
  /** Ids of the habits already done today. */
  doneToday: ReadonlySet<string>;
  /** Each habit's done and skipped days, at least of this week: a finished week asks nothing more. */
  doneDates?: ReadonlyMap<string, ReadonlySet<string>>;
  skippedDates?: ReadonlyMap<string, ReadonlySet<string>>;
  today: string;
  now: Date;
  days?: number;
};

/** The habits that still ask for something on a day `offset` days from today. */
const waitingOn = (
  { habits, doneToday, doneDates, skippedDates }: PlanInput,
  date: string,
  offset: number,
) =>
  habits.filter(
    (habit) =>
      !(offset === 0 && doneToday.has(habit.id)) &&
      isDue(scheduleOf(habit), date, doneDates?.get(habit.id), skippedDates?.get(habit.id)),
  );

const byTime = (a: { at: Date }, b: { at: Date }) => a.at.getTime() - b.at.getTime();
const minutesOf = (time: { hour: number; minute: number }) => time.hour * 60 + time.minute;

/**
 * The reminders to schedule for the next days. A reminder says what is waiting in its part of the
 * day: the habits due that day and its open to-dos; what is for any time of the day is in the last
 * reminder of the day. Today leaves out what is already done; a day with nothing waiting gets none,
 * and neither does a time that has passed.
 */
export function planReminders(input: PlanInput): PlannedReminder[] {
  const { settings, todos, today, now, days = reminderDays } = input;
  const enabled = settings.filter((setting) => setting.enabled);
  const last = enabled.reduce<ReminderSetting | null>(
    (latest, setting) => (!latest || minutesOf(setting) >= minutesOf(latest) ? setting : latest),
    null,
  );
  const planned: PlannedReminder[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(today, offset);
    const waiting = waitingOn(input, date, offset);
    for (const setting of enabled) {
      const at = momentOf(date, setting.hour, setting.minute);
      if (at <= now) continue;
      const here = (item: { timeOfDay: TimeOfDay }) =>
        item.timeOfDay === setting.timeOfDay || (item.timeOfDay === 'anytime' && setting === last);
      const dueHabits = waiting.filter(here);
      const names = [
        ...dueHabits.filter((habit) => !habit.quit).map((habit) => habit.name),
        ...todos
          .filter((todo) => here(todo) && todo.date === date && !todo.done)
          .map((todo) => todo.title),
      ];
      const avoid = dueHabits.filter((habit) => habit.quit).map((habit) => habit.name);
      if (names.length === 0 && avoid.length === 0) continue;
      planned.push({
        id: `${date}-${setting.timeOfDay}`,
        at,
        ...reminderMessage(setting.timeOfDay, names, avoid),
      });
    }
  }
  return planned.sort(byTime);
}

/** The reminders of the habits that have a time of their own (medication at 08:00). */
export function planHabitReminders(input: PlanInput): PlannedReminder[] {
  const { today, now, days = reminderDays } = input;
  const planned: PlannedReminder[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(today, offset);
    for (const habit of waitingOn(input, date, offset)) {
      const time = parseTime(habit.reminderTime);
      if (!time) continue;
      const at = momentOf(date, time.hour, time.minute);
      if (at <= now) continue;
      planned.push({
        id: `${date}-habit-${habit.id}`,
        at,
        title: habit.emoji ? `${habit.emoji} ${habit.name}` : habit.name,
        body: habit.quit ? 'Keep holding out today.' : 'Time for this one.',
      });
    }
  }
  return planned.sort(byTime);
}

/**
 * Everything to schedule: the detailed reminders of the next days, soonest first, and after the
 * days they cover a plain daily one, so the phone does not go quiet while Hive stays closed.
 * Never more than a phone keeps pending.
 */
export function planAllReminders(input: PlanInput): PlannedReminder[] {
  const all = [...planReminders(input), ...planHabitReminders(input)].sort(byTime);
  if (all.length === 0) return [];
  // Room for the plain ones: they matter most when Hive has not been opened for long.
  const detailed = all.slice(0, maxReminders - (fallbackDays - reminderDays));
  // Within the detailed days, a day without a reminder has nothing waiting: it stays quiet.
  const covered = momentOf(addDays(input.today, reminderDays - 1), 23, 59);
  const reached = all.length > detailed.length ? detailed[detailed.length - 1]?.at : undefined;
  const from = reached ?? covered;
  const times = [
    ...input.settings.filter((setting) => setting.enabled),
    ...input.habits.flatMap((habit) => parseTime(habit.reminderTime) ?? []),
  ].sort((a, b) => minutesOf(a) - minutesOf(b));
  const time = times[0];
  if (!time) return detailed;

  const plain: PlannedReminder[] = [];
  for (let offset = 1; offset < fallbackDays; offset += 1) {
    const date = addDays(input.today, offset);
    const at = momentOf(date, time.hour, time.minute);
    if (at <= from || detailed.length + plain.length >= maxReminders) continue;
    plain.push({
      id: `${date}-daily`,
      at,
      title: 'Your habits are waiting',
      body: 'Open Hive to see what is planned for today.',
    });
  }
  return [...detailed, ...plain];
}

/** What tells whether a scheduled reminder is still the planned one: its moment and its words. */
export const reminderKey = ({ at, title, body }: Omit<PlannedReminder, 'id'>) =>
  `${at.getTime()}|${title}|${body}`;

/**
 * What to change so the phone holds exactly `planned`: reminders that are already scheduled as
 * planned are left alone, so ticking a habit does not rebuild two weeks of them.
 */
export function reminderChanges(
  scheduled: readonly { id: string; key: string | null }[],
  planned: readonly PlannedReminder[],
): { cancel: string[]; schedule: PlannedReminder[] } {
  const wanted = new Map(planned.map((reminder) => [reminder.id, reminderKey(reminder)]));
  const kept = new Set(
    scheduled.filter(({ id, key }) => key !== null && wanted.get(id) === key).map(({ id }) => id),
  );
  return {
    cancel: scheduled.filter(({ id }) => !kept.has(id)).map(({ id }) => id),
    schedule: planned.filter(({ id }) => !kept.has(id)),
  };
}
