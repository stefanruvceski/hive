// Which reminders to put on the phone's clock for the coming days. Pure: the app plans them again
// whenever something changes, so a workout that gets done takes its evening reminder away.
import { analyzeDay, analyzeWeek, type DayResult, isTraining } from './analysis';
import {
  addDays,
  daysOfMonth,
  mondayOf,
  momentOf,
  monthName,
  monthOf,
  shiftMonth,
  weekdayOf,
  weekRange,
} from './days';
import { activitiesOn, between, type HealthData, planFor, planOfWeek } from './health-data';
import { formatHours, formatNumber, sum } from './numbers';
import { type NoticeKind, noticeOn } from './prefs';
import { deloadReason, recoveryOn } from './recovery';
import { ringsOn } from './targets';
import { isRest, isStrength } from './types';

export type Notice = {
  id: string;
  kind: NoticeKind;
  at: Date;
  title: string;
  body: string;
  /** Where a tap goes. */
  to: 'week' | 'day' | 'plan' | 'body' | 'coach';
  date: string;
};

/** Far enough that a week without opening the app still reminds. */
export const NOTICE_DAYS = 7;

/** Up to then a workout gets one reminder: the morning one would come minutes from the one before it. */
const EARLY_UNTIL = '07:00';
/** From later ones "Still time for it?" would come together with their own reminder, or during them. */
const EVENING_UNTIL = '18:00';

const minutesBefore = (time: string, minutes: number): string | null => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const total = hour * 60 + minute - minutes;
  if (total < 0) return null;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export function planNotices(data: HealthData, now: Date, today: string): Notice[] {
  const notices: Notice[] = [];
  const days = Array.from({ length: NOTICE_DAYS }, (_, index) => addDays(today, index));
  for (const date of days) {
    const add = (
      kind: NoticeKind,
      time: string,
      title: string,
      body: string,
      to: Notice['to'] = 'day',
    ) => {
      const at = momentOf(date, time);
      if (at <= now || !noticeOn(data.prefs, kind)) return;
      notices.push({ id: `health-${kind}-${date}`, kind, at, title, body, to, date });
    };
    addWorkoutNotices(data, date, today, add);
    addHabitNotices(data, date, today, add);
    addWeeklyNotices(data, date, today, add);
  }
  return notices.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The day has a sauna and no minutes of it are logged yet. */
const isSaunaOpen = ({ plan, sessions }: DayResult): boolean =>
  plan !== null && plan.sauna && !sessions.some((session) => session.saunaMinutes > 0);

type Add = (kind: NoticeKind, time: string, title: string, body: string, to?: Notice['to']) => void;

function addWorkoutNotices(data: HealthData, date: string, today: string, add: Add) {
  const plan = planFor(data, date);
  if (!plan) return;
  const day = analyzeDay(data, date, today);
  const open = day.status !== 'done';
  if (isRest(plan.kind)) {
    const body =
      plan.kind === 'walk'
        ? 'An easy walk keeps you moving.'
        : 'Sleep, food and water do the work.';
    if (open) add('rest-day', '08:00', 'Rest day', body);
  } else if (open) {
    const recovery = date === today ? recoveryOn(data, today) : null;
    const [hour = '06'] = plan.time.split(':');
    // An early workout is announced before it starts, not at six when it is already under way.
    const morning = hour < '06' ? '05:00' : '06:00';
    const before = minutesBefore(plan.time, 30);
    // One reminder for an early workout: the one before it, which then says what the morning one would.
    const onlyBefore =
      before !== null && plan.time <= EARLY_UNTIL && noticeOn(data.prefs, 'pre-workout');
    if (!onlyBefore) {
      add(
        'morning',
        morning,
        `Today: ${plan.title}`,
        recovery?.reason ?? `At ${plan.time}. ${plan.note}`.trim(),
      );
    }
    if (before) {
      const advice = onlyBefore ? [recovery?.reason, plan.note].filter(Boolean).join(' ') : '';
      const ready = isStrength(plan.kind)
        ? 'Your bells and last time’s numbers are ready.'
        : 'Time to get ready.';
      add('pre-workout', before, `${plan.title} in 30 minutes`, advice || ready);
    }
    if (plan.time <= EVENING_UNTIL) {
      add(
        'evening',
        '19:00',
        `Still time for ${plan.title}?`,
        'Did it without the watch? Check it off.',
      );
    }
  }
  if (isSaunaOpen(day)) {
    add('sauna', '20:00', 'Sauna today?', 'Add the minutes to today’s workout.');
  }
  // Tomorrow's is planned while today's workout is open, and taken back once it is done.
  const yesterday = analyzeDay(data, addDays(date, -1), today);
  const missed = yesterday.status === 'missed' && date === today;
  if (missed || (yesterday.status === 'open' && isTraining(yesterday))) {
    add(
      'missed',
      '08:00',
      `Missed yesterday: ${yesterday.plan?.title ?? 'workout'}`,
      'Move it to a rest day this week, or check it off if you did it.',
      'week',
    );
  }
}

function addHabitNotices(data: HealthData, date: string, today: string, add: Add) {
  if (date === today) {
    // Sleep can't be fixed in the evening; the plan and a planned sauna have their own reminders.
    const saunaAsked = noticeOn(data.prefs, 'sauna') && isSaunaOpen(analyzeDay(data, today, today));
    const left = ringsOn(data, today, today).filter(
      ({ reached, kind }) =>
        !reached && kind !== 'sleep' && kind !== 'plan' && !(kind === 'sauna' && saunaAsked),
    );
    if (left.length > 0) {
      add(
        'rings',
        '20:00',
        left.length === 1 ? 'One ring to close' : `${left.length} rings to close`,
        left.map((ring) => `${ring.title} ${ring.label}`).join(' · '),
        'week',
      );
    }
    const slept = data.wellnessOn.get(today)?.sleepSeconds ?? null;
    if (slept !== null && slept < 7 * 3600) {
      add('bedtime', '22:00', 'Early night?', `Last night was ${formatHours(slept)}.`, 'week');
    }
  }
  const last = data.weights.at(-1)?.date;
  if (last !== undefined && last < addDays(date, -3)) {
    add('weigh-in', '08:00', 'Weigh-in', 'Step on the scale before breakfast.', 'body');
  }
}

function addWeeklyNotices(data: HealthData, date: string, today: string, add: Add) {
  const monday = mondayOf(date);
  const weekday = weekdayOf(date);
  add(
    'coach-daily',
    '06:15',
    'Your morning check-in',
    'Yesterday reviewed, advice for today.',
    'coach',
  );
  if (weekday === 7) {
    const next = addDays(date, 1);
    if (!data.weekPlans.has(next)) {
      add(
        'plan-review',
        '18:00',
        'Plan next week',
        `${weekRange(next)}: keep it or change it.`,
        'plan',
      );
    }
    if (monday === mondayOf(today)) {
      const { done, planned, minutes } = analyzeWeek(data, monday, today).summary;
      add(
        'week-recap',
        '19:00',
        `Week: ${done} of ${planned} done`,
        `${minutes} minutes of training. See what went well and what to change.`,
        'coach',
      );
    }
  }
  if (weekday === 1) {
    const reason = date <= addDays(today, 1) ? deloadReason(data, date) : null;
    if (reason) add('deload', '07:30', 'A lighter week?', reason, 'plan');
  }
  if (date.endsWith('-01') && date <= addDays(today, 1)) {
    add('month-recap', '09:00', ...monthRecap(data, shiftMonth(monthOf(date), -1), today), 'week');
  }
  if (date === today && isWatchSilent(data, today)) {
    add(
      'no-data',
      '12:00',
      'Nothing from the watch for 3 days',
      'Open Garmin Connect so it syncs, then refresh Health.',
      'week',
    );
  }
}

function monthRecap(data: HealthData, month: string, today: string): [string, string] {
  const days = daysOfMonth(month);
  const training = days.map((day) => analyzeDay(data, day, today)).filter(isTraining);
  const done = training.filter((day) => day.status === 'done').length;
  const seconds = sum(
    between(data.activities, days[0] ?? '', days.at(-1) ?? '').map((activity) => activity.seconds),
  );
  return [
    `${monthName(month)}: ${done} of ${training.length} workouts`,
    `${formatNumber(seconds / 3600, 1)} hours of training.`,
  ];
}

/** Two or more swims and runs were planned in the last three days and nothing arrived. */
function isWatchSilent(data: HealthData, today: string): boolean {
  if (data.activities.length === 0) return false;
  const days = [1, 2, 3].map((back) => addDays(today, -back));
  if ([today, ...days].some((day) => activitiesOn(data, day).length > 0)) return false;
  const planned = days.filter((day) => {
    const plan = planOfWeek(data, mondayOf(day)).find((entry) => entry.weekday === weekdayOf(day));
    return plan && !isRest(plan.kind) && !isStrength(plan.kind);
  });
  return planned.length >= 2;
}
