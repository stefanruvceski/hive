import { router } from 'expo-router';

export const addHabit = () => router.push('/habits/new');
export const openMood = () => router.push('/habits/mood');
export const openHistory = () => router.push('/habits/history');
export const openArchived = () => router.push('/habits/archived');
export const openReminders = () => router.push('/habits/reminders');
export const openBackup = () => router.push('/habits/backup');
