// Brings the history of the first Health app in from its backup file.
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';

import { healthKeys } from './keys';
import {
  healthActivities,
  healthCoachNotes,
  healthIntensity,
  healthMarks,
  healthNights,
  healthPlanDays,
  healthPrefs,
  healthSessions,
  healthWeights,
  healthWellness,
} from './schema';
import { putSession } from './session-store';
import { type OldBackup, readOldBackup } from '../domain/old-backup';

export type ImportCounts = {
  workouts: number;
  activities: number;
  weights: number;
  nights: number;
};

/**
 * All or nothing. Importing the same file twice changes nothing, and nothing already in Health is
 * replaced, except the settings and the plan, which are the reason to import first.
 */
export function storeOldBackup(old: OldBackup): ImportCounts {
  getDb().transaction((tx) => {
    for (const [key, value] of Object.entries(old.prefs)) {
      tx.insert(healthPrefs)
        .values({ key, value })
        .onConflictDoUpdate({ target: healthPrefs.key, set: { value } })
        .run();
    }
    for (const [week, days] of old.plans) {
      for (const day of days) {
        const row = { ...day, week };
        tx.insert(healthPlanDays)
          .values(row)
          .onConflictDoUpdate({ target: [healthPlanDays.week, healthPlanDays.weekday], set: row })
          .run();
      }
    }
    const known = new Set(
      tx
        .select({ id: healthSessions.id })
        .from(healthSessions)
        .all()
        .map((row) => row.id),
    );
    for (const session of old.sessions) if (!known.has(session.id)) putSession(tx, session);
    for (const row of old.activities) {
      tx.insert(healthActivities).values(row).onConflictDoNothing().run();
    }
    for (const row of old.weights) {
      tx.insert(healthWeights).values(row).onConflictDoNothing().run();
    }
    for (const row of old.wellness) {
      tx.insert(healthWellness).values(row).onConflictDoNothing().run();
    }
    for (const row of old.nights) tx.insert(healthNights).values(row).onConflictDoNothing().run();
    for (const row of old.intensity) {
      tx.insert(healthIntensity).values(row).onConflictDoNothing().run();
    }
    const marks = [
      ...old.doneByHand.map((key) => ({ kind: 'done' as const, key, date: key })),
      ...old.deloadWeeks.map((key) => ({ kind: 'deload' as const, key, date: key })),
    ];
    for (const row of marks) tx.insert(healthMarks).values(row).onConflictDoNothing().run();
    for (const note of old.coach) {
      tx.insert(healthCoachNotes)
        .values({ ...note, createdAt: `${note.date}T12:00:00.000Z` })
        .onConflictDoNothing()
        .run();
    }
  });
  return {
    workouts: old.sessions.length,
    activities: old.activities.length,
    weights: old.weights.length,
    nights: old.nights.length,
  };
}

export function useImportOldBackup() {
  const queryClient = useQueryClient();
  return useMutation({
    /** The text of the file. */
    mutationFn: async (file: string) => storeOldBackup(readOldBackup(file)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.all }),
  });
}
