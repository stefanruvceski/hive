import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassSurface } from '@/components/ui/glass-surface';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { formatTime } from '@/utils/time';

import { ask } from '../../components/ask';
import { FeederScreen, type FeederView } from '../../components/feeder-screen';
import { type Applied, useApplyPlan } from '../../components/use-apply-plan';
import type { LogRow } from '../../data/log';
import { daysLabel } from '../../domain/day-order';
import { dayOfEntry } from '../../domain/history';
import { isOn, readPlan, samePlan } from '../../domain/meal-plan';
import { portionsLabel, timeOf } from '../../domain/meals';

/** What Hive sent and what it saw, the newest first, with a way back to an earlier schedule. */
export function FeederHistory() {
  return (
    <FeederScreen id="feeder-history" title="History" scrolls={false} banners={false}>
      {(view) => <Entries view={view} />}
    </FeederScreen>
  );
}

/** How it ended, in words that claim no more than is known. */
function resultLabel({ kind, result }: LogRow): string {
  if (result === 'failed') return kind === 'plan' ? 'Not changed' : 'Not sent';
  if (result === 'unknown')
    return kind === 'plan' ? 'Not confirmed' : 'Hive doesn’t know if it arrived';
  if (result === 'sent') return 'Sent';
  return kind === 'plan' ? 'Saved' : 'Reported by the feeder';
}

function Entries({ view }: { view: FeederView }) {
  const { feeder, log } = view;
  const insets = useSafeAreaInsets();
  const formatDate = useFormatDate();
  const { apply, saving } = useApplyPlan(feeder);

  const restore = async (row: LogRow): Promise<Applied> => {
    const next = readPlan(row.planBefore);
    if (!next) return 'failed';
    const meals = next
      .map((meal) =>
        [
          timeOf(meal),
          portionsLabel(meal.portions),
          daysLabel(meal, feeder.order),
          ...(isOn(meal) ? [] : ['off']),
        ].join(', '),
      )
      .join('\n');
    if (!(await ask('Use this schedule again?', meals, 'Use it'))) return 'cancelled';
    return apply({ next, note: 'Brought back an earlier schedule', ends: feeder.overrides });
  };

  return (
    <FlatList
      data={log}
      keyExtractor={(row) => row.id}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
      ListEmptyComponent={
        <EmptyState
          title="Nothing yet"
          description="Feedings you send from Hive and changes to the schedule show up here."
          testID="feeder-history-empty"
        />
      }
      renderItem={({ item, index }) => {
        const at = new Date(item.at);
        const day = dayOfEntry(item);
        const before = log[index - 1];
        const canRestore =
          (item.kind === 'plan' || item.kind === 'reset') &&
          item.result !== 'failed' &&
          !item.oneDay &&
          item.planBefore !== null &&
          !samePlan(readPlan(item.planBefore), feeder.plan);
        return (
          <>
            {before && dayOfEntry(before) === day ? null : (
              <ThemedText type="listHeader" role="heading" style={styles.day}>
                {formatDate(day)}
              </ThemedText>
            )}
            <GlassSurface
              kind="glass"
              blur={false}
              radius={Layout.radius.row}
              style={styles.row}
              testID={`feeder-log-${item.id}`}>
              <View accessible style={styles.text}>
                <ThemedText>{item.note}</ThemedText>
                <ThemedText type="hint">
                  {`${formatTime(at.getHours(), at.getMinutes())} · ${resultLabel(item)}`}
                </ThemedText>
              </View>
              {canRestore ? (
                <TextButton
                  label="Use the schedule from before this"
                  align="start"
                  disabled={saving || !feeder.status.online || feeder.status.signIn}
                  onPress={() => void restore(item)}
                  testID={`feeder-restore-${item.id}`}
                />
              ) : null}
            </GlassSurface>
          </>
        );
      }}
      testID="feeder-history-list"
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.two,
  },
  day: { paddingTop: Spacing.two },
  row: { padding: Spacing.three },
  text: { gap: Spacing.half },
});
