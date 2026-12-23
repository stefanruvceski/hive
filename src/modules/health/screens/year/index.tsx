import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { Stat, Stats } from '../../components/stat';
import type { HealthData } from '../../domain/health-data';
import { formatDuration, formatHours, formatNumber, formatShort } from '../../domain/numbers';
import { type YearStats, yearStats } from '../../domain/progress';

const firstYear = (data: HealthData, today: string) =>
  Number(
    [data.activities[0]?.date, data.sessions[0]?.date, today]
      .filter(Boolean)
      .sort()[0]
      ?.slice(0, 4),
  );

/** The year as a few sentences, for sharing. */
function yearText(stats: YearStats): string {
  return [
    `My ${stats.year}: ${stats.done} planned workouts, ${stats.activeDays} active days, ${formatNumber(stats.hours)} hours of training.`,
    stats.runKm > 0 ? `Ran ${formatShort(stats.runKm)} km.` : '',
    stats.swimKm > 0 ? `Swam ${formatShort(stats.swimKm)} km.` : '',
    stats.liftedKg > 0 ? `Lifted ${formatNumber(stats.liftedKg)} kg.` : '',
    stats.records > 0 ? `${stats.records} personal records.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function YearScreen() {
  const today = useToday();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  return (
    <HealthPage id="health-year" title="Year in review">
      {(data) => {
        const stats = yearStats(data, year, today);
        return (
          <>
            <View style={styles.years}>
              <GlassButton
                icon={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
                label="Previous year"
                disabled={year <= firstYear(data, today)}
                onPress={() => setYear(year - 1)}
                testID="health-year-earlier"
              />
              <ThemedText type="title" testID="health-year-number">
                {year}
              </ThemedText>
              <GlassButton
                icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                label="Next year"
                disabled={year >= thisYear}
                onPress={() => setYear(year + 1)}
                testID="health-year-later"
              />
            </View>
            <Card title="You showed up" testID="health-year-consistency">
              <Stats>
                <Stat
                  label="Planned and done"
                  value={String(stats.done)}
                  note={`of ${stats.planned}`}
                />
                <Stat label="Active days" value={String(stats.activeDays)} />
                <Stat label="Training" value={formatNumber(stats.hours)} unit="h" />
              </Stats>
              {stats.bestMonth ? (
                <ThemedText type="hint">
                  {`Best month: ${stats.bestMonth.name}, with ${stats.bestMonth.done} workouts.${stats.longestStreak > 1 ? ` Longest streak: ${stats.longestStreak} perfect weeks.` : ''}`}
                </ThemedText>
              ) : null}
            </Card>
            {stats.runKm + stats.swimKm > 0 ? (
              <Card title="Distance" testID="health-year-cardio">
                <Stats>
                  <Stat label="Run" value={formatShort(stats.runKm)} unit="km" />
                  <Stat label="Swim" value={formatShort(stats.swimKm)} unit="km" />
                  <Stat label="Longest run" value={formatShort(stats.longestRunKm)} unit="km" />
                  {stats.bestRunPace ? (
                    <Stat label="Best run" value={formatDuration(stats.bestRunPace)} unit="/km" />
                  ) : null}
                  {stats.bestSwimPace ? (
                    <Stat
                      label="Best swim"
                      value={formatDuration(stats.bestSwimPace)}
                      unit="/100 m"
                    />
                  ) : null}
                </Stats>
              </Card>
            ) : null}
            {stats.strengthWorkouts > 0 ? (
              <Card title="Strength" testID="health-year-strength">
                <Stats>
                  <Stat label="Lifted" value={formatNumber(stats.liftedKg)} unit="kg" />
                  <Stat label="Workouts" value={String(stats.strengthWorkouts)} />
                  <Stat label="Records" value={String(stats.records)} />
                </Stats>
                {stats.topExercise ? (
                  <ThemedText type="hint">{`Most weight moved: ${stats.topExercise}.`}</ThemedText>
                ) : null}
              </Card>
            ) : null}
            {stats.saunaHours > 0 || stats.hrv !== null || stats.sleepSeconds !== null ? (
              <Card title="Recovery" testID="health-year-recovery">
                <Stats>
                  {stats.saunaHours > 0 ? (
                    <Stat label="Sauna" value={formatShort(stats.saunaHours)} unit="h" />
                  ) : null}
                  {stats.sleepSeconds !== null ? (
                    <Stat label="Sleep a night" value={formatHours(stats.sleepSeconds)} />
                  ) : null}
                  {stats.hrv !== null ? (
                    <Stat label="HRV" value={String(Math.round(stats.hrv))} unit="ms" />
                  ) : null}
                </Stats>
              </Card>
            ) : null}
            <View style={styles.share}>
              <GlassButton
                icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }}
                label="Share your year"
                onPress={() => void Share.share({ message: yearText(stats) })}
                testID="health-year-share"
              />
            </View>
          </>
        );
      }}
    </HealthPage>
  );
}

const styles = StyleSheet.create({
  years: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  share: { alignItems: 'center' },
});
