import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { GlassButton } from '@/components/ui/glass-button';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { Spacing } from '@/constants/theme';

import { GroupBody } from './components/group-body';
import { useSplitState } from '../../data/queries';

/** One group: who owes whom (simplified or pair by pair), settle up, and everything added. */
export function SplitGroup({ id }: { id: string }) {
  const state = useSplitState();
  const group = state.data?.groups.find((g) => g.id === id);
  return (
    <ModuleScreen
      id="split-group"
      title={group?.name ?? 'Group'}
      scrolls={false}
      trailing={
        group ? (
          <View style={styles.actions}>
            <GlassButton
              icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
              label="Group settings"
              onPress={() =>
                router.push({ pathname: '/split/group-settings', params: { id: group.id } })
              }
              testID="split-group-settings"
            />
            {/* An archived group is closed: its notice offers to unarchive it first. */}
            {group.archivedAt ? null : (
              <GlassButton
                icon={{ ios: 'plus', android: 'add', web: 'add' }}
                label="Add expense"
                onPress={() =>
                  router.push({ pathname: '/split/expense', params: { groupId: group.id } })
                }
                testID="split-group-add"
              />
            )}
          </View>
        ) : null
      }>
      <QueryGate queries={[state]} id="split-group">
        {state.data && group ? (
          <GroupBody data={state.data} group={group} />
        ) : (
          <EmptyState title="This group is gone" testID="split-group-missing" />
        )}
      </QueryGate>
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', gap: Spacing.two } });
