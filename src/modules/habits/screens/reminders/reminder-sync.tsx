import { router, useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';

import { useReminderTap } from '../../data/reminder-notifications';
import { useReminderSync } from '../../data/reminder-sync';

// Survives the component remounting: one tap opens Habits once.
let opened: string | null = null;

type NavigationState = { routes: readonly { name: string; state?: unknown }[] };

const isState = (value: unknown): value is NavigationState =>
  typeof value === 'object' && value !== null && 'routes' in value && Array.isArray(value.routes);

/** Whether a route is open somewhere in the stack (expo-router nests it under its own root). */
function hasRoute(state: unknown, name: string): boolean {
  return (
    isState(state) &&
    state.routes.some((route) => route.name === name || hasRoute(route.state, name))
  );
}

/** Renders nothing; opens Habits when a reminder is tapped, also the one that launched the app. */
export function HabitsReminderTap() {
  const tap = useReminderTap();
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    if (!tap || tap === opened) return;
    opened = tap;
    // With Habits already open somewhere below, go back to it instead of stacking a second one.
    // On a cold start there is no navigation state yet: nothing is open.
    const isOpen = navigation.isReady() && hasRoute(navigation.getRootState(), 'habits/index');
    if (isOpen) router.dismissTo('/habits');
    else router.push('/habits');
  }, [tap, navigation]);

  return null;
}

/** Renders nothing; keeps the scheduled reminders up to date. */
export function HabitsReminderPlan() {
  useReminderSync();
  return null;
}

/** Both of the above at once. */
export function HabitsReminderSync() {
  return (
    <>
      <HabitsReminderPlan />
      <HabitsReminderTap />
    </>
  );
}
