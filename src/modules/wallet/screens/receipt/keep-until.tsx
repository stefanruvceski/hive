import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { Group } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { useToday } from '@/hooks/use-today';
import { toIsoDate } from '@/utils/format-date';

import { requestKeepPermission } from '../../data/keep-notifications';
import { type Receipt, useKeepReceipt } from '../../data/receipt-queries';

/** The usual time to return something bought at a distance; only where the calendar starts. */
const DEFAULT_DAYS = 14;

/** Until when something can be returned or is under warranty; Hive reminds the day before. */
export function KeepUntil({ receipt }: { receipt: Receipt }) {
  const today = useToday();
  const keep = useKeepReceipt();
  const [silent, setSilent] = useState(false);
  const { id, keepUntil } = receipt;

  const set = (date: string) => {
    keep.mutate({ id, keepUntil: date });
    // Without notifications the date is still kept and shown here.
    requestKeepPermission().then(
      (granted) => setSilent(!granted),
      () => setSilent(true),
    );
  };
  const start = () => {
    const [year = 0, month = 1, day = 1] = today.split('-').map(Number);
    set(toIsoDate(new Date(year, month - 1, day + DEFAULT_DAYS)));
  };

  return (
    <Group title="Return or warranty">
      {keepUntil ? (
        <View style={styles.set}>
          <View style={styles.date}>
            <DateField
              label="Last day"
              value={keepUntil}
              onChange={set}
              testID="wallet-receipt-keep-date"
            />
          </View>
          <TextButton
            label="Remove"
            onPress={() => keep.mutate({ id, keepUntil: null })}
            testID="wallet-receipt-keep-remove"
          />
        </View>
      ) : (
        <TextButton
          label="Remind me before the last day"
          align="start"
          onPress={start}
          testID="wallet-receipt-keep"
        />
      )}
      {silent ? (
        <ThemedText type="hint" role="status" testID="wallet-receipt-keep-silent">
          Notifications are off for Hive, so it cannot remind you. Turn them on in Settings.
        </ThemedText>
      ) : null}
      {keep.isError ? (
        <ThemedText themeColor="danger" role="alert" testID="wallet-receipt-keep-failed">
          The date was not saved. Try again.
        </ThemedText>
      ) : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  set: { flexDirection: 'row', alignItems: 'flex-end' },
  date: { flex: 1 },
});
