import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';

import {
  isWaitingForRate,
  type Rule,
  useCatchUpRecurring,
  useDeleteRule,
  useStopRule,
} from '../../../data/recurring-queries';
import { entryAmount } from '../../../domain/labels';
import { describeRule, isStopped, nextOccurrence } from '../../../domain/recurring';

type Props = { rule: Rule; name: string; owner: string; today: string };

/** One rule: what, how often and when next, with Stop, Resume and Delete. */
export function RuleRow({ rule, name, owner, today }: Props) {
  const formatDate = useFormatDate();
  const ripple = useRipple();
  const stop = useStopRule();
  const remove = useDeleteRule();
  const catchUp = useCatchUpRecurring();
  const stopped = isStopped(rule, today);
  const next = stopped ? null : nextOccurrence(rule, today);
  const waiting = !stopped && isWaitingForRate(rule, today);
  const { text } = entryAmount(rule);
  const detail = [
    describeRule(rule),
    owner,
    rule.note,
    stopped ? 'stopped' : next ? `next on ${formatDate(next)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const confirmDelete = () =>
    Alert.alert('Delete this rule?', 'The entries it already added stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(rule.id, {
            onError: () =>
              showSnackbar({ message: 'Could not delete the rule. Try again.', tone: 'error' }),
          }),
      },
    ]);
  const getRate = () =>
    catchUp.mutate(today, {
      onSuccess: ({ waiting: left }) => {
        if (left.some((day) => day.currency === rule.currency)) {
          showSnackbar({
            message: `Still no ${rule.currency} rate. Check the connection or add one in Exchange rates.`,
            tone: 'error',
          });
        }
      },
    });

  return (
    <View style={styles.row} testID={`money-rule-${rule.id}`}>
      <Pressable
        role="button"
        aria-label={`Edit rule ${name}, ${text}, ${detail}`}
        onPress={() => router.push({ pathname: '/money/rule', params: { id: rule.id } })}
        android_ripple={ripple}
        testID={`money-rule-edit-${rule.id}`}
        style={({ pressed }) => [styles.text, pressFade(pressed)]}>
        <ThemedText>{`${name} · ${text}`}</ThemedText>
        <ThemedText type="footnote" themeColor="textTertiary">
          {detail}
        </ThemedText>
      </Pressable>
      {waiting ? (
        <>
          <ThemedText type="footnote" themeColor="danger" testID={`money-rule-waiting-${rule.id}`}>
            {`Waiting for a ${rule.currency} rate to add what is due.`}
          </ThemedText>
          <TextButton
            label="Get the rate"
            align="start"
            onPress={getRate}
            disabled={catchUp?.isPending}
            testID={`money-rule-rate-${rule.id}`}
          />
        </>
      ) : null}
      <View style={styles.actions}>
        <TextButton
          label={stopped ? 'Resume' : 'Stop'}
          align="start"
          onPress={() => stop.mutate({ id: rule.id, endDate: stopped ? null : today })}
          testID={`money-rule-stop-${rule.id}`}
        />
        <TextButton
          label="Delete"
          destructive
          onPress={confirmDelete}
          testID={`money-rule-delete-${rule.id}`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.one },
  text: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.three },
});
