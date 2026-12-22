import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { useCompletions, useHabits } from './queries';
import { hasReminderPermission, scheduleReminders } from './reminder-notifications';
import { useReminderSettings } from './reminder-queries';
import { useTodos } from './todo-queries';
import { doneDatesFor, skippedDatesFor } from '../domain/goal';
import { planAllReminders } from '../domain/reminders';
import { weekStart } from '../domain/schedule';

/** Ticks often come in a row (and each is followed by a refetch): one plan for all of them. */
const settleMs = 500;

/** Counts the times the app came to the foreground: a new value means "look again". */
function useForegroundCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setCount((current) => current + 1);
    });
    return () => subscription.remove();
  }, []);
  return count;
}

/**
 * Keeps the scheduled reminders in step with the habits, to-dos, what is done this week and the
 * reminder settings: the coming days are planned again whenever any of them changes, and when the
 * app opens or comes back to the foreground (the time zone or the permission may have changed).
 * Mounted once, at the root, so it runs without opening Habits.
 */
export function useReminderSync() {
  const today = useToday();
  const habits = useHabits().data;
  const completions = useCompletions(weekStart(today)).data;
  const todos = useTodos(today).data;
  const settings = useReminderSettings().data;
  const foreground = useForegroundCount();
  const planned = useRef(false);

  useEffect(() => {
    if (!habits || !completions || !todos || !settings) return;
    // A newer change supersedes this one: once cancelled it schedules nothing, so an older plan
    // never lands after a newer one.
    let cancelled = false;
    const sync = async () => {
      const doneDates = doneDatesFor(habits, completions);
      const plan = planAllReminders({
        settings,
        habits,
        todos,
        doneToday: new Set(
          [...doneDates].filter(([, dates]) => dates.has(today)).map(([id]) => id),
        ),
        doneDates,
        skippedDates: skippedDatesFor(completions),
        today,
        now: new Date(),
      });
      // Without permission nothing can be scheduled; turning a reminder on asks for it.
      if (plan.length > 0 && !(await hasReminderPermission())) return;
      if (cancelled) return;
      await scheduleReminders(plan);
    };
    const timer = setTimeout(
      () => {
        planned.current = true;
        sync().catch((error: unknown) => logAppError('habits.reminders', error));
      },
      planned.current ? settleMs : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [habits, completions, todos, settings, today, foreground]);
}
