// Asking the coach, and keeping what it said.
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';

import { askClaude, askCoach } from './coach-client';
import { healthKeys } from './keys';
import { healthCoachNotes } from './schema';
import { cleanAnswer, type CoachKind, dayPrompt, weekPrompt } from '../domain/coach';
import type { HealthData } from '../domain/health-data';
import { newWorkoutsInstructions } from '../domain/new-workouts';

export type CoachQuestion = { data: HealthData; kind: CoachKind; date: string; today: string };

/** The week of `date` (a Monday), or the day itself. */
export const coachPrompt = ({ data, kind, date, today }: CoachQuestion): string =>
  kind === 'week' ? weekPrompt(data, date, today) : dayPrompt(data, date);

function keepNote(kind: CoachKind, date: string, text: string) {
  const row = { kind, date, text, createdAt: new Date().toISOString() };
  getDb()
    .insert(healthCoachNotes)
    .values(row)
    .onConflictDoUpdate({ target: [healthCoachNotes.kind, healthCoachNotes.date], set: row })
    .run();
}

export function useAskCoach() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (question: CoachQuestion) => {
      const { data, kind, date } = question;
      keepNote(kind, date, await askCoach(kind, coachPrompt(question), data.prefs.coachModel));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.coach() }),
  });
}

/** New exercises for the strength days, exactly as Claude wrote them; the screen reads them. */
export const useAskNewWorkouts = () =>
  useMutation({
    mutationFn: ({ prompt, model }: { prompt: string; model: string }) =>
      askClaude(newWorkoutsInstructions, prompt, model),
  });

/** Keeps an answer copied from the Claude app. */
export function useKeepCoachAnswer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      kind,
      date,
      answer,
    }: {
      kind: CoachKind;
      date: string;
      answer: string;
    }) => {
      const text = cleanAnswer(answer);
      if (!text) throw new Error('There is no answer to keep.');
      keepNote(kind, date, text);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.coach() }),
  });
}
