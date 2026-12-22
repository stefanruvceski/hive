import { useEffect, useState } from 'react';

import { HabitsReminderPlan, HabitsReminderTap } from './screens/reminders/reminder-sync';

/** Reading the habits for the reminders waits for the first screen, but not longer than this. */
const START_LIMIT_MS = 5000;

/**
 * Renders nothing. A tapped reminder opens Habits right away; planning the coming reminders starts
 * once the first screen is drawn, and is done again on every change, on a new day and whenever the
 * app comes to the foreground (`useReminderSync`).
 */
export function HabitsStartupSync() {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    // Jest has no idle callbacks.
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(() => setIdle(true), 0);
      return () => clearTimeout(timer);
    }
    const handle = requestIdleCallback(() => setIdle(true), { timeout: START_LIMIT_MS });
    return () => cancelIdleCallback(handle);
  }, []);

  return (
    <>
      <HabitsReminderTap />
      {idle ? <HabitsReminderPlan /> : null}
    </>
  );
}
