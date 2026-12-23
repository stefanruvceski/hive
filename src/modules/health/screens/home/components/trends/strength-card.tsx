import { useState } from 'react';

import { Chips } from '@/components/ui/form-fields';

import { Card } from '../../../../components/card';
import { Chart } from '../../../../components/chart';
import { dateShort } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { formatDuration, formatKg } from '../../../../domain/numbers';
import { doneExercises, exerciseHistory } from '../../../../domain/strength';
import type { SessionExercise } from '../../../../domain/types';

const keyOf = (exercise: SessionExercise) => exercise.exerciseId ?? exercise.name;

/** The exercises done most often, each with its heaviest weight over time. */
function favourites(data: HealthData, count = 6) {
  const seen = new Map<string, { exercise: SessionExercise; times: number }>();
  for (const session of data.sessions.slice(-40)) {
    for (const exercise of doneExercises(session)) {
      const known = seen.get(keyOf(exercise));
      seen.set(keyOf(exercise), { exercise, times: (known?.times ?? 0) + 1 });
    }
  }
  return [...seen.values()]
    .filter(({ times }) => times > 1)
    .sort((a, b) => b.times - a.times)
    .slice(0, count)
    .map(({ exercise }) => exercise);
}

export function StrengthCard({ data }: { data: HealthData }) {
  const list = favourites(data);
  const [chosen, setChosen] = useState<string | null>(null);
  const exercise = list.find((entry) => keyOf(entry) === chosen) ?? list[0];
  if (!exercise) return null;
  const history = exerciseHistory(data.sessions, exercise);
  const loaded = history.some((point) => point.kg > 0);
  return (
    <Card title="Strength" testID="health-strength">
      <Chips
        label="Exercise"
        options={list.map((entry) => ({ value: keyOf(entry), label: entry.name }))}
        value={keyOf(exercise)}
        onChange={setChosen}
        idPrefix="health-strength"
      />
      <Chart
        kind="line"
        entries={history.map((point) => ({
          key: point.date,
          label: `${dateShort(point.date)}${loaded && !exercise.timed ? `, ${point.reps} reps` : ''}`,
          value: loaded ? point.kg : point.reps,
        }))}
        format={(value) =>
          loaded ? formatKg(value) : exercise.timed ? formatDuration(value) : `${value} reps`
        }
        tint="health"
        label={`${exercise.name}, heaviest set`}
        from={dateShort(history[0]?.date ?? '')}
        to={dateShort(history.at(-1)?.date ?? '')}
        testID="health-chart-strength"
      />
    </Card>
  );
}
