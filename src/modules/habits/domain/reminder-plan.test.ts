import { parseTime } from '@/utils/time';

import {
  defaultReminders,
  fallbackDays,
  maxReminders,
  planAllReminders,
  planReminders,
  reminderChanges,
  reminderDays,
  reminderKey,
  type ReminderSetting,
} from './reminders';

// Tuesday 3 November 2026, 07:00 local.
const now = new Date(2026, 10, 3, 7, 0);
const on = (...parts: ReminderSetting['timeOfDay'][]): ReminderSetting[] =>
  defaultReminders.map((r) => ({ ...r, enabled: parts.includes(r.timeOfDay) }));
const habit = (id: string, extra = {}) => ({
  id,
  name: id,
  emoji: '💊',
  timeOfDay: 'morning' as const,
  scheduleType: 'daily' as const,
  scheduleDays: null,
  scheduleTimes: null,
  ...extra,
});
const input = (over: Partial<Parameters<typeof planReminders>[0]> = {}) => ({
  settings: on('morning'),
  habits: [habit('run')],
  todos: [],
  doneToday: new Set<string>(),
  today: '2026-11-03',
  now,
  ...over,
});

describe('what a reminder lists', () => {
  it('puts Anytime things in the last reminder of the day only', () => {
    const planned = planReminders(
      input({
        settings: on('morning', 'evening'),
        habits: [habit('run'), habit('water', { timeOfDay: 'anytime' })],
        todos: [
          { id: 't', title: 'Buy milk', date: '2026-11-03', timeOfDay: 'anytime', done: false },
        ],
        days: 1,
      }),
    );
    expect(planned.map((p) => p.body)).toEqual([
      'This morning you have run waiting.',
      'This evening you have water and Buy milk waiting.',
    ]);
  });

  it('leaves a weekly habit out for the rest of a finished week', () => {
    const planned = planReminders(
      input({
        habits: [habit('gym', { scheduleType: 'weekly', scheduleTimes: 1 })],
        doneDates: new Map([['gym', new Set(['2026-11-02'])]]),
        days: 7,
      }),
    );
    // Monday 9 November starts the next week.
    expect(planned.map((p) => p.id)).toEqual(['2026-11-09-morning']);
  });

  it('leaves a skipped day out', () => {
    const planned = planReminders(
      input({ skippedDates: new Map([['run', new Set(['2026-11-03'])]]), days: 2 }),
    );
    expect(planned.map((p) => p.id)).toEqual(['2026-11-04-morning']);
  });

  it('leaves out a habit with its own reminder: it would come twice', () => {
    const pills = habit('Pills', { reminderTime: '08:15' });
    const bodies = (habits: ReturnType<typeof habit>[]) =>
      planAllReminders(input({ habits, days: 1 })).filter((p) => p.id.startsWith('2026-11-03'));
    expect(bodies([habit('run'), pills]).map((p) => [p.title, p.body])).toEqual([
      ['Good morning ☀️', 'This morning you have run waiting.'],
      ['💊 Pills', 'Time for this one.'],
    ]);
    expect(bodies([pills]).map((p) => p.title)).toEqual(['💊 Pills']);
    // A time that can't be read never reminds, so the habit stays in the list.
    expect(bodies([habit('Pills', { reminderTime: 'soon' })])[0]?.body).toContain('Pills');
  });

  it('words a habit to quit as holding out, not as waiting', () => {
    const smoking = habit('Smoking', { quit: true });
    expect(planReminders(input({ habits: [habit('run'), smoking], days: 1 }))[0]?.body).toBe(
      'This morning you have run waiting. Keep avoiding Smoking.',
    );
    expect(planReminders(input({ habits: [smoking], days: 1 }))[0]?.body).toBe(
      'This morning: keep avoiding Smoking.',
    );
  });
});

describe('planAllReminders', () => {
  it('covers two weeks in detail, then nudges once a day', () => {
    const planned = planAllReminders(input());
    expect(planned.filter((p) => p.id.endsWith('-morning'))).toHaveLength(reminderDays);
    expect(planned.filter((p) => p.id.endsWith('-daily'))).toHaveLength(
      fallbackDays - reminderDays,
    );
    expect(planned[reminderDays]?.id).toBe('2026-11-17-daily');
  });

  it('never plans more than a phone keeps, and the plain ones follow the last detailed one', () => {
    const planned = planAllReminders(
      input({
        settings: on('morning', 'afternoon', 'evening'),
        habits: ['a', 'b', 'c', 'd'].map((id) => habit(id, { reminderTime: '09:30' })),
      }),
    );
    expect(planned.length).toBeLessThanOrEqual(maxReminders);
    const times = planned.map((p) => p.at.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(planned[planned.length - 1]?.id).toMatch(/-daily$/);
  });

  it('is empty when nothing is on', () => {
    expect(planAllReminders(input({ settings: defaultReminders }))).toEqual([]);
  });

  it('reminds of a habit at its own time, also with the parts of the day off', () => {
    const planned = planAllReminders(
      input({ settings: defaultReminders, habits: [habit('Pills', { reminderTime: '08:15' })] }),
    );
    expect(planned[0]).toMatchObject({
      id: '2026-11-03-habit-Pills',
      at: new Date(2026, 10, 3, 8, 15),
      title: '💊 Pills',
    });
  });
});

describe('parseTime', () => {
  it.each([
    ['08:05', { hour: 8, minute: 5 }],
    ['23:59', { hour: 23, minute: 59 }],
    ['24:00', null],
    ['8:5', null],
    [null, null],
  ])('%s', (text, time) => {
    expect(parseTime(text)).toEqual(time);
  });
});

describe('reminderChanges', () => {
  const planned = planReminders(input({ days: 3 }));
  const scheduled = planned.map((p) => ({ id: p.id, key: reminderKey(p) }));

  it('touches nothing when the plan is what is scheduled', () => {
    expect(reminderChanges(scheduled, planned)).toEqual({ cancel: [], schedule: [] });
  });

  it('replaces only what changed, and what another version scheduled', () => {
    const [first, second, third] = scheduled;
    const changes = reminderChanges(
      [
        { ...first!, key: 'old words' },
        second!,
        { id: third!.id, key: null },
        { id: 'x', key: 'x' },
      ],
      planned,
    );
    expect(changes.cancel).toEqual([first!.id, third!.id, 'x']);
    expect(changes.schedule.map((p) => p.id)).toEqual([first!.id, third!.id]);
  });
});
