import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { HiveLogo } from '@/components/ui/hive-logo';
import { Layout, Spacing } from '@/constants/theme';
import { useLogo } from '@/hooks/use-logo';
import { isApiConfigured } from '@/lib/api';
import { getAppInfo } from '@/lib/app-info';

import { useErrorLog } from '../use-error-log';
import { useHealth } from '../use-health';
import { updatesAvailable, useUpdateCheck } from '../use-update-check';
import { SettingsGroup } from './settings-group';
import { SettingsRow } from './settings-row';

const info = getAppInfo();

const rows: { label: string; value: string; code?: boolean; testID: string }[] = [
  { label: 'Variant', value: info.variant, testID: 'app-info-variant' },
  { label: 'Version', value: info.version, testID: 'app-info-version' },
  { label: 'Runtime', value: info.runtimeVersion, code: true, testID: 'app-info-runtime' },
  { label: 'Channel', value: info.updateChannel, testID: 'app-info-channel' },
  {
    label: 'Update',
    value: info.isEmbeddedLaunch ? 'embedded' : info.updateId,
    code: true,
    testID: 'app-info-update',
  },
];

/** Server reachability. Rendered only when an API URL is configured — Hive is local-first. */
function ServerRow() {
  const health = useHealth();
  // Inline three-state row — background info, not core content (agent-rules/14 §2).
  const serverValue = health.isPending
    ? 'checking…'
    : health.isError
      ? 'unreachable'
      : health.data.status;

  return <SettingsRow label="Server" value={serverValue} testID="app-info-server" />;
}

/** What this app is: the logo, the name and one line. */
function Brand() {
  return (
    <View style={styles.brand} accessible testID="settings-brand">
      <HiveLogo logo={useLogo()} />
      <View style={styles.brandText}>
        <ThemedText type="headline">Hive</ThemedText>
        <ThemedText type="body" themeColor="textSecondary">
          Your small apps in one place.
        </ThemedText>
      </View>
    </View>
  );
}

function UpdateRow() {
  const { checking, check } = useUpdateCheck();
  return (
    <SettingsRow
      label={checking ? 'Checking…' : 'Check for Update'}
      action
      disabled={checking}
      onPress={check}
      testID="settings-update"
    />
  );
}

function Help() {
  const errors = useErrorLog();
  return (
    <SettingsGroup
      title="Help"
      footnote="A report holds the build details below and the last errors, not your data. You see it first and choose who gets it."
      testID="settings-help">
      <SettingsRow
        label="Report a Problem…"
        action
        onPress={errors.share}
        testID="settings-report"
      />
      {errors.count > 0 && (
        <SettingsRow
          label="Clear Error Log"
          value={String(errors.count)}
          onPress={errors.clear}
          testID="settings-errors-clear"
        />
      )}
    </SettingsGroup>
  );
}

/** Help, then build and OTA metadata. Reachable in production: it makes bug reports actionable. */
export function AppInfoCard() {
  return (
    <>
      <Help />
      <SettingsGroup title="About" testID="app-info-card" titleTestID="settings-about">
        <Brand />
        {updatesAvailable && <UpdateRow />}
        {rows.map((row) => (
          <SettingsRow
            key={row.label}
            label={row.label}
            value={row.value}
            valueType={row.code ? 'code' : 'row'}
            testID={row.testID}
          />
        ))}
        {isApiConfigured() && <ServerRow />}
        <SettingsRow
          label="Licences"
          action
          onPress={() => router.push('/licenses')}
          testID="settings-licenses"
        />
      </SettingsGroup>
    </>
  );
}

const styles = StyleSheet.create({
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
    padding: Layout.listRow.paddingHorizontal,
  },
  brandText: {
    flex: 1,
    gap: Spacing.half,
  },
});
