import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { ProgressBar } from '../../../../components/progress-bar';
import { dateShort, monthName, monthOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { formatShort } from '../../../../domain/numbers';
import { badges, challenges } from '../../../../domain/progress';

/** This month's challenges and every badge, the earned ones first. */
export function BadgesCard({ data, today }: { data: HealthData; today: string }) {
  const all = badges(data, today);
  const earned = all.filter((badge) => badge.earnedOn !== null);
  const list = [...earned, ...all.filter((badge) => badge.earnedOn === null)];
  return (
    <Card
      title={`${monthName(monthOf(today))} challenges`}
      value={`${earned.length} of ${all.length} badges`}
      testID="health-challenges">
      {challenges(data, today).map((challenge) => (
        <ProgressBar
          key={challenge.id}
          title={challenge.title}
          label={`${formatShort(challenge.current)} / ${formatShort(challenge.target)} ${challenge.unit}`}
          share={challenge.current / challenge.target}
          tint="habits"
          testID={`health-challenge-${challenge.id}`}
        />
      ))}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="health-badges">
        <View style={styles.badges}>
          {list.map((badge) => (
            <View
              key={badge.id}
              accessible
              aria-label={`${badge.title}, ${badge.about}, ${badge.earnedOn ? `earned ${dateShort(badge.earnedOn)}` : 'not earned yet'}`}
              style={styles.badge}>
              {/* Only the picture is dimmed: on a light screen dimmed words were 2.7:1. */}
              <ThemedText style={[styles.emoji, badge.earnedOn === null && styles.ahead]}>
                {badge.emoji}
              </ThemedText>
              <ThemedText type="tileLabel" style={styles.center}>
                {badge.title}
              </ThemedText>
              <ThemedText type="footnote" numberOfLines={2} style={styles.center}>
                {badge.earnedOn ? dateShort(badge.earnedOn) : badge.about}
              </ThemedText>
            </View>
          ))}
        </View>
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', gap: Spacing.three },
  badge: { width: Layout.health.badge.width, alignItems: 'center', gap: Spacing.half },
  ahead: { opacity: 0.6 },
  emoji: { fontSize: Layout.health.badge.emoji },
  center: { textAlign: 'center' },
});
