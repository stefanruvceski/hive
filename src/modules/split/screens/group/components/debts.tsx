import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { formatExact } from '@/utils/amount';

import { type Group as SplitGroupRow, useSetSimplify } from '../../../data/queries';
import { debts, type GroupLedger, transfersSaved } from '../../../domain/balances';
import { balanceText } from '../../../domain/overview';
import { shareText } from '../../components/share-text';

/** Who owes whom, with Settle up on each debt, sharing it as text and the simplify switch. */
export function Debts({
  group,
  ledger,
  name,
  me,
  nothingYet,
}: {
  group: SplitGroupRow;
  ledger: GroupLedger;
  name: (id: string) => string;
  me: string | undefined;
  nothingYet: boolean;
}) {
  const setSimplify = useSetSimplify();
  const open = debts(ledger);
  const saved = transfersSaved(ledger);
  const amount = (minor: number) => formatExact(minor, group.currency);

  return (
    <Group title="Who owes whom">
      {open.length === 0 ? (
        <ThemedText themeColor="textSecondary" testID="split-group-settled">
          {nothingYet ? 'Nothing added yet.' : 'All settled up.'}
        </ThemedText>
      ) : (
        open.map((d) => (
          <View key={`${d.fromId}-${d.toId}`} style={styles.debt}>
            <View style={styles.debtText}>
              <ThemedText testID={`split-debt-${d.fromId}-${d.toId}`}>
                {`${name(d.fromId)} → ${name(d.toId)}`}
              </ThemedText>
              <ThemedText type="headline">{amount(d.amount)}</ThemedText>
            </View>
            <PrimaryButton
              label="Settle up"
              size="compact"
              onPress={() =>
                router.push({
                  pathname: '/split/settle',
                  params: {
                    groupId: group.id,
                    fromId: d.fromId,
                    toId: d.toId,
                    amount: String(d.amount),
                  },
                })
              }
              testID={`split-settle-${d.fromId}-${d.toId}`}
            />
          </View>
        ))
      )}
      {nothingYet ? null : (
        <TextButton
          label="Share balance"
          align="start"
          onPress={() =>
            // Read by someone else: "You" would mean them.
            shareText(balanceText(group.name, open, (id) => (id === me ? 'Me' : name(id)), amount))
          }
          testID="split-group-share"
        />
      )}
      {group.members.length > 2 || saved > 0 || !group.simplify ? (
        <View style={styles.simplify}>
          <View style={styles.debtText}>
            <ThemedText>Simplify debts</ThemedText>
            <ThemedText type="footnote" themeColor="textTertiary" testID="split-simplify-note">
              {saved > 0
                ? `${saved === 1 ? '1 transfer' : `${saved} transfers`} fewer: if A owes B and B owes C, A pays C.`
                : 'As few transfers as possible: if A owes B and B owes C, A pays C.'}
            </ThemedText>
          </View>
          <ToggleSwitch
            value={group.simplify}
            onValueChange={(simplify) => setSimplify.mutate({ groupId: group.id, simplify })}
            label="Simplify debts"
            testID="split-simplify"
          />
        </View>
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  debt: {
    flexDirection: 'row',
    alignItems: 'center',
    // With large text the button goes under the debt instead of squeezing it.
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  debtText: { flexGrow: 1, flexShrink: 1, flexBasis: '50%', gap: Spacing.half },
  simplify: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
});
