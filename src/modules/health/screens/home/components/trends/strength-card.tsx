import { useState } from 'react';

import { Chips } from '@/components/ui/form-fields';

import { Card } from '../../../../components/card';
import { Chart } from '../../../../components/chart';
import { dateShort } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { formatDuration, formatKg } from '../../../../domain/numbers';
import { exerciseHistory, exerciseKeyOf, favourites } from '../../../../domain/strength';

export function StrengthCard({ data }: { data: HealthData }) {
  const list = favourites(data.sessions);
  const [chosen, setChosen] = useState<string | null>(null);
  const exercise = list.find((entry) => exerciseKeyOf(entry) === chosen) ?? list[0];
  if (!exercise) return null;
  const history = exerciseHistory(data.sessions, exercise);
  const loaded = history.some((point) => point.kg > 0);
  return (
    <Card title="Strength" testID="health-strength">
      <Chips
        label="Exercise"
        options={list.map((entry) => ({ value: exerciseKeyOf(entry), label: entry.name }))}
        value={exerciseKeyOf(exercise)}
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
