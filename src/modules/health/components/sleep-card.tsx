import { ThemedText } from '@/components/themed-text';

import { Card } from './card';
import { NightChart } from './night-chart';
import { ProgressBar } from './progress-bar';
import { sleepScoreOn } from './sleep-score';
import { Stat, Stats } from './stat';
import type { HealthData } from '../domain/health-data';
import { formatHours, formatSpan } from '../domain/numbers';
import { nightStats, scoreWord } from '../domain/sleep';

type Props = {
  data: HealthData;
  /** The day the night ended. */
  today: string;
  /** Leave the card out without a night, instead of saying so. */
  hideEmpty?: boolean;
  /** How the score came to be. */
  details?: boolean;
};

export function SleepCard({ data, today, hideEmpty = false, details = false }: Props) {
  const night = data.nightOn.get(today);
  const wellness = data.wellnessOn.get(today);
  if (!night) {
    const seconds = wellness?.sleepSeconds ?? null;
    const score = sleepScoreOn(data, today);
    if (seconds === null && hideEmpty) return null;
    return (
      <Card
        title="Last night"
        value={seconds === null ? undefined : formatHours(seconds)}
        testID="health-sleep">
        <ThemedText type="hint">
          {seconds === null
            ? 'No sleep from the watch yet. It arrives after the morning sync.'
            : score !== null
              ? `Sleep score ${score}. Turn on Health Connect to see the stages.`
              : 'Turn on Health Connect to see the stages.'}
        </ThemedText>
      </Card>
    );
  }
  const stats = nightStats(night, data.prefs.targets.sleepHours);
  return (
    <Card
      title="Last night"
      value={`${formatSpan(stats.asleep)} · ${scoreWord(stats.score)} ${stats.score}`}
      testID="health-sleep">
      <NightChart stats={stats} testID="health-sleep-chart" />
      {details ? (
        <>
          <Stats>
            <Stat label="Efficiency" value={`${stats.efficiency}%`} />
            <Stat label="Fell asleep in" value={formatSpan(stats.latency)} />
            <Stat label="Awakenings" value={String(stats.awakenings)} />
          </Stats>
          {stats.parts.map((part) => (
            <ProgressBar
              key={part.name}
              title={part.name}
              label={`${part.points} / ${part.of}`}
              share={part.points / part.of}
              tint="drawify"
              testID={`health-sleep-${part.name.split(' ')[0]?.toLowerCase()}`}
            />
          ))}
        </>
      ) : null}
    </Card>
  );
}
