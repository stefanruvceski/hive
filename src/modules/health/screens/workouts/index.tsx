import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';

import { HealthPage } from '../../components/health-page';
import { dateShort, dayShort } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { allWorkouts, type ListedWorkout } from '../../domain/workout-list';
import { openDay } from '../links';

export function WorkoutsScreen() {
  return (
    <HealthPage id="health-workouts" title="Your workouts" scrolls={false}>
      {(data) => <WorkoutList data={data} />}
    </HealthPage>
  );
}

function WorkoutList({ data }: { data: HealthData }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <SectionList
      sections={allWorkouts(data)}
      keyExtractor={(row) => row.id}
      renderItem={({ item }) => <WorkoutRow row={item} />}
      renderSectionHeader={({ section }) => (
        <ThemedText type="section" role="heading" style={styles.month}>
          {section.title}
        </ThemedText>
      )}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={[styles.content, { paddingBottom: bottom + Spacing.five }]}
      ListEmptyComponent={
        <EmptyState
          title="No workouts yet"
          description="Finish one, or connect your watch, and it shows here."
          testID="health-workouts-empty"
        />
      }
      testID="health-workouts-list"
    />
  );
}

function WorkoutRow({ row }: { row: ListedWorkout }) {
  const ripple = useRipple();
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} blur={false} style={styles.surface}>
      <Pressable
        role="button"
        aria-label={`${dateShort(row.date)}, ${row.title}, ${row.about}`}
        onPress={() => openDay(row.date)}
        android_ripple={ripple}
        testID={`health-workout-row-${row.id}`}
        style={({ pressed }) => [styles.row, pressFade(pressed)]}>
        <View style={styles.date}>
          <ThemedText type="footnote">{dayShort(row.date)}</ThemedText>
          <ThemedText type="segmentSelected">{Number(row.date.slice(8))}</ThemedText>
        </View>
        <View style={styles.text}>
          <ThemedText type="action">{row.title}</ThemedText>
          <ThemedText type="hint">{row.about}</ThemedText>
        </View>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  month: { paddingTop: Spacing.three, paddingBottom: Spacing.two },
  surface: { marginBottom: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    paddingVertical: Spacing.two,
    borderRadius: Layout.radius.row,
    overflow: 'hidden',
  },
  date: { alignItems: 'center', minWidth: Layout.listRow.leading },
  text: { flex: 1, gap: Spacing.half },
});
