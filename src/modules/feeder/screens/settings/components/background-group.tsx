import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { canWorkInBackground } from '@/lib/background-task';

import type { FeederView } from '../../../components/feeder-screen';
import { InfoRow } from '../../../components/info-row';
import { requestNoticePermission } from '../../../data/reminder-notifications';
import { useSetFeederSettings } from '../../../data/settings-queries';
import { readTime } from '../../../domain/home-summary';

const LABEL = 'Check while Hive is closed';

/** Saved at once, unlike the numbers above it. Turning it on needs notifications. */
export function BackgroundGroup({ view }: { view: FeederView }) {
  const { settings, status } = view.feeder;
  const save = useSetFeederSettings();
  const guard = useSubmitGuard();
  if (!canWorkInBackground) return null;

  const change = async (on: boolean, release: () => void) => {
    if (on && !(await requestNoticePermission().catch(() => false))) {
      release();
      showSnackbar({
        message: 'Allow notifications for Hive in the phone’s settings first.',
        tone: 'error',
      });
      return;
    }
    save.mutate(
      { backgroundChecks: on },
      {
        onError: () => showSnackbar({ message: 'This was not saved. Try again.', tone: 'error' }),
        onSettled: release,
      },
    );
  };

  return (
    <Group title="Background checks">
      <View style={styles.row}>
        <ThemedText style={styles.label}>{LABEL}</ThemedText>
        <ToggleSwitch
          label={LABEL}
          value={settings.backgroundChecks}
          onValueChange={(on) => guard((release) => void change(on, release))}
          testID="feeder-background"
        />
      </View>
      <ThemedText type="hint">
        Puts a meal back after a one-day change and keeps the widgets fresh. About every 30 minutes;
        battery saving can delay it, and after “Force stop” nothing runs until you open Hive.
      </ThemedText>
      {settings.backgroundChecks ? (
        <InfoRow
          label="Last check in the background"
          value={status.backgroundAt ? readTime(status.backgroundAt, view.now) : 'Not yet'}
          testID="feeder-background-at"
        />
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: Layout.minTouchAndroid,
  },
  label: { flex: 1 },
});
