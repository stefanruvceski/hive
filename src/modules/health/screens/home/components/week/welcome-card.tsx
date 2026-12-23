import { StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { useAccounts } from '../../../../data/account-queries';
import { openConnections, openSettings } from '../../../links';

/** The first time: how to bring in what is already known. Gone after the first workout. */
export function WelcomeCard() {
  const accounts = useAccounts().data;
  if (!accounts) return null;
  const connected = accounts.intervals || accounts.garmin !== null;
  return (
    <Card
      title={connected ? 'Almost there' : 'Start here'}
      about={
        connected
          ? 'Pull down to read the watch for the first time.'
          : 'Connect your watch and Health fills in your workouts, sleep and recovery by itself.'
      }
      testID="health-welcome">
      <View style={styles.actions}>
        {connected ? null : (
          <PrimaryButton
            label="Connect the watch"
            onPress={openConnections}
            testID="health-welcome-connect"
          />
        )}
        <TextButton
          label="Import from the first Health app"
          onPress={openSettings}
          testID="health-welcome-import"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ actions: { gap: Spacing.one } });
