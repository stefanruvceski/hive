// Where things in Health lead. One place, so every card opens the same screen.
import { router } from 'expo-router';

export const openDay = (date: string) =>
  router.push({ pathname: '/health/day/[date]', params: { date } });
export const openWorkout = (id: string) =>
  router.push({ pathname: '/health/workout/[id]', params: { id } });
export const openDone = (id: string) =>
  router.push({ pathname: '/health/done/[id]', params: { id } });
export const openExercise = (id: string) =>
  router.push({ pathname: '/health/exercise/[id]', params: { id } });
export const openTimer = (id: string) =>
  router.push({ pathname: '/health/timer/[id]', params: { id } });
export const openPlan = (week: string) =>
  router.push({ pathname: '/health/plan', params: { week } });
export const openNewWorkouts = (week: string) =>
  router.push({ pathname: '/health/new-workouts', params: { week } });
export const openCoach = (kind: 'week' | 'day', date: string) =>
  router.push({ pathname: '/health/coach', params: { kind, date } });
export const openShare = (date: string) =>
  router.push({ pathname: '/health/share', params: { date } });
export const openPocket = (date: string) =>
  router.push({ pathname: '/health/pocket', params: { date } });
export const openFigurine = (id: string) =>
  router.push({ pathname: '/health/figurine', params: { id } });
export const openSettings = () => router.push('/health/settings');
export const openConnections = () => router.push('/health/connections');
export const openWorkouts = () => router.push('/health/workouts');
export const openYear = () => router.push('/health/year');
