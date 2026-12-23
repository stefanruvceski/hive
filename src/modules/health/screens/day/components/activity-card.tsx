import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';
import { AppTints, Layout, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { Card } from '../../../components/card';
import { Stat, Stats } from '../../../components/stat';
import {
  formatDistance,
  formatDuration,
  formatMinutes,
  formatNumber,
  formatShort,
} from '../../../domain/numbers';
import {
  type Activity,
  type Interval,
  isRun,
  isSwim,
  pacePer100,
  pacePerKm,
} from '../../../domain/types';
import { mainSet, workReps } from '../../../domain/verdicts';

type Row = [label: string, value: string | null];
const text = <T,>(value: T | undefined | null, format: (value: T) => string): string | null =>
  value === undefined || value === null ? null : format(value);
const whole = (unit: string) => (value: number) => `${Math.round(value)} ${unit}`.trim();
const feels = ['', 'Strong', 'Good', 'Normal', 'Poor', 'Weak'];

/** Everything else the watch said about a workout; only what it really sent. */
function moreAbout({ details, load, elapsedSeconds, seconds, type }: Activity): Row[] {
  const kmh = (value: number) => `${formatNumber(value * 3.6, 1)} km/h`;
  return [
    ['Training load', text(load, whole(''))],
    ['Whole time', elapsedSeconds - seconds > 60 ? formatDuration(elapsedSeconds) : null],
    ['Calories', text(details.calories, whole('kcal'))],
    ['Climb', text(details.elevation, whole('m'))],
    ['Average speed', isSwim(type) ? null : text(details.averageSpeed, kmh)],
    ['Highest speed', isSwim(type) ? null : text(details.maxSpeed, kmh)],
    ['Cadence', text(details.cadence, whole('a minute'))],
    ['Stride', text(details.stride, (value) => `${formatNumber(value, 2)} m`)],
    ['Power', text(details.watts, whole('W'))],
    ['Normalized power', text(details.normalizedWatts, whole('W'))],
    ['Intensity', text(details.intensity, whole('%'))],
    ['Efficiency', text(details.efficiency, (value) => formatNumber(value, 2))],
    ['Decoupling', text(details.decoupling, (value) => `${formatNumber(value, 1)}%`)],
    ['TRIMP', text(details.trimp, whole(''))],
    ['Fitness', text(details.fitness, whole(''))],
    ['Fatigue', text(details.fatigue, whole(''))],
    ['Pool', text(details.poolLength, whole('m'))],
    ['Lengths', text(details.lengths, whole(''))],
    ['Effort', text(details.effort, (value) => `${value} of 10`)],
    ['Felt', text(details.feel, (value) => feels[Math.round(value)] ?? '')],
    ['Temperature', text(details.temperature, whole('°C'))],
    ['Laps', text(details.laps, whole(''))],
    ['Recorded with', details.device ?? null],
  ];
}

/** One workout from the watch: the numbers that matter, the zones, the reps, and the rest on demand. */
export function ActivityCard({
  activity,
  reps,
}: {
  activity: Activity;
  reps: readonly Interval[] | null;
}) {
  const [open, setOpen] = useState(false);
  const pace = isRun(activity.type)
    ? pacePerKm(activity)
    : isSwim(activity.type)
      ? pacePer100(activity)
      : null;
  const more = moreAbout(activity).filter((row): row is [string, string] => Boolean(row[1]));
  return (
    <Card title={activity.name} value={activity.time} testID={`health-activity-${activity.id}`}>
      <Stats>
        <Stat label="Time" value={formatDuration(activity.seconds)} />
        {activity.meters > 0 ? (
          <Stat label="Distance" value={formatDistance(activity.meters)} />
        ) : null}
        {pace ? (
          <Stat
            label="Pace"
            value={formatDuration(pace)}
            unit={isRun(activity.type) ? '/km' : '/100 m'}
          />
        ) : null}
        {activity.averageHr ? (
          <Stat
            label="Heart rate"
            value={String(Math.round(activity.averageHr))}
            unit="bpm"
            note={activity.maxHr ? `max ${Math.round(activity.maxHr)}` : null}
          />
        ) : null}
      </Stats>
      <Zones activity={activity} />
      {reps ? <Reps reps={reps} /> : null}
      {activity.details.description ? (
        <ThemedText type="hint">{activity.details.description}</ThemedText>
      ) : null}
      {open
        ? more.map(([label, value]) => (
            <View key={label} style={styles.row} accessible aria-label={`${label}, ${value}`}>
              <ThemedText type="hint" style={styles.label}>
                {label}
              </ThemedText>
              <ThemedText type="segment">{value}</ThemedText>
            </View>
          ))
        : null}
      {more.length > 0 ? (
        <TextButton
          label={open ? 'Less' : 'All numbers'}
          align="start"
          onPress={() => setOpen(!open)}
          testID={`health-activity-${activity.id}-more`}
        />
      ) : null}
    </Card>
  );
}

/** Time in each heart rate zone: one color, stronger with the effort. */
function Zones({ activity }: { activity: Activity }) {
  const theme = useTheme();
  const color = AppTints.health[useThemeName()];
  const { zoneSeconds = [], zoneLimits = [] } = activity.details;
  const longest = Math.max(...zoneSeconds, 0);
  if (longest === 0) return null;
  return (
    <View style={styles.zones}>
      {zoneSeconds.map((seconds, index) => {
        const low = index === 0 ? null : zoneLimits[index - 1];
        const range = low ? `from ${low}` : zoneLimits[0] ? `to ${zoneLimits[0]}` : '';
        return (
          <View
            key={index}
            accessible
            aria-label={`Zone ${index + 1}, ${range} bpm, ${formatMinutes(seconds)}`}
            style={styles.zone}>
            <ThemedText type="footnote" style={styles.zoneName}>{`Z${index + 1}`}</ThemedText>
            <View style={[styles.track, { backgroundColor: theme.segmentTrack }]}>
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: color,
                    opacity: 0.4 + (0.6 * (index + 1)) / zoneSeconds.length,
                    width: `${(seconds / longest) * 100}%`,
                  },
                ]}
              />
            </View>
            <ThemedText type="footnote" style={styles.zoneTime}>
              {formatDuration(seconds)}
            </ThemedText>
          </View>
        );
      })}
    </View>
  );
}

function Reps({ reps }: { reps: readonly Interval[] }) {
  const work = workReps(reps);
  const main = mainSet(work);
  if (work.length < 2) return null;
  return (
    <View style={styles.reps}>
      <ThemedText type="action">Reps</ThemedText>
      {work.map((rep, index) => (
        <View key={index} style={styles.row}>
          <ThemedText type="hint" style={styles.label}>
            {`${index + 1}. ${Math.round(rep.meters)} m${main.includes(rep) ? '' : ', not in the main set'}`}
          </ThemedText>
          <ThemedText type="segment">
            {`${formatDuration(rep.seconds)} · ${formatDuration(rep.seconds / (rep.meters / 100))}/100 m`}
          </ThemedText>
          {rep.maxHr ? (
            <ThemedText type="hint">{`${formatShort(Math.round(rep.maxHr))} bpm`}</ThemedText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const { bar, ring } = Layout.health;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two },
  label: { flex: 1 },
  zones: { gap: Spacing.one },
  zone: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  zoneName: { width: Spacing.four },
  zoneTime: { minWidth: ring.size / 2, textAlign: 'right' },
  track: { flex: 1, height: bar, borderRadius: bar / 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: bar / 2 },
  reps: { gap: Spacing.one },
});
