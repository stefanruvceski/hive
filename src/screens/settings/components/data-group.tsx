import { useAppSettings } from '@/hooks/use-app-settings';
import { formatBytes } from '@/utils/bytes';

import { useDeleteAllData, useStorageUsed } from '../use-app-data';
import { SettingsGroup } from './settings-group';
import { SettingsRow } from './settings-row';

/** What Hive takes on the phone, and the way to take all of it away. */
export function DataGroup() {
  const lockedApps = useAppSettings().data?.lockedApps ?? [];
  const { data: used, isError } = useStorageUsed();
  const remove = useDeleteAllData(lockedApps);
  const size = (bytes: number | undefined) =>
    bytes === undefined ? (isError ? 'Unknown' : '…') : formatBytes(bytes);

  return (
    <SettingsGroup
      title="Storage"
      footnote="Your data is only on this phone, and in the backups you make."
      testID="settings-data">
      <SettingsRow label="Your Data" value={size(used?.database)} testID="settings-data-size" />
      <SettingsRow
        label="Copies on This Phone"
        value={size(used?.copies)}
        testID="settings-data-copies"
      />
      <SettingsRow
        label="Delete All Data…"
        action="danger"
        disabled={remove.busy}
        onPress={remove.start}
        testID="settings-delete-all"
      />
    </SettingsGroup>
  );
}
