import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Chips, Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { GarminCard } from './garmin-card';
import { PhoneHealthCard } from './phone-health-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { type KeyName, useAccounts, useCoachModels, useSaveKey } from '../../data/account-queries';
import { useSetPrefs, useSyncs } from '../../data/health-queries';
import { serviceMessage } from '../../data/service-error';
import { useSyncHealth } from '../../data/sync';
import { dateShort } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';

/** Everything outside the phone: what it brings, whether it is connected, and how to connect it. */
export function ConnectionsScreen() {
  return (
    <HealthPage id="health-connections" title="Watch and services">
      {(data) => <Connections data={data} />}
    </HealthPage>
  );
}

const at = (moment: string | undefined) => {
  if (!moment) return null;
  const date = new Date(moment);
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `Last read ${dateShort(day)} at ${date.toTimeString().slice(0, 5)}.`;
};

function Connections({ data }: { data: HealthData }) {
  const accounts = useAccounts().data;
  const syncs = useSyncs().data ?? {};
  if (!accounts) return null;
  return (
    <>
      <GarminCard account={accounts.garmin} />
      <KeyCard
        name="intervals"
        title="intervals.icu"
        connected={accounts.intervals}
        about="Brings your swims, runs, heart rate, sleep, HRV and weight from the watch. The key is at intervals.icu, Settings, Developer."
        status={at(syncs['intervals'])}
        page="https://intervals.icu/settings"
        athlete={data.prefs.intervalsAthlete}
      />
      <PhoneHealthCard data={data} status={at(syncs['phone'])} />
      <KeyCard
        name="garminPersonal"
        title="Garmin Personal API"
        connected={accounts.garminPersonal}
        about="Garmin’s official read-only key. Adds the brisk walks your watch noticed by itself to your training time."
        status={at(syncs['garmin'])}
        page="https://connect.garmin.com/app/settings/personalApiToken"
      />
      <KeyCard
        name="coach"
        title="Coach"
        connected={accounts.coach}
        about="Your own Claude API key, so the coach answers here. Without it the question goes through the Claude app."
        page="https://platform.claude.com/settings/keys"
      />
      {accounts.coach ? <CoachModel data={data} /> : null}
      <ThemedText type="footnote">
        Keys and sign-ins stay on this phone, in its protected storage. They are never in a backup.
      </ThemedText>
    </>
  );
}

type KeyCardProps = {
  name: KeyName;
  title: string;
  about: string;
  connected: boolean;
  status?: string | null;
  /** Where the key is made. */
  page: string;
  /** Asks for the athlete too. */
  athlete?: string;
};

function KeyCard({ name, title, about, connected, status, page, athlete }: KeyCardProps) {
  const save = useSaveKey();
  const sync = useSyncHealth();
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState('');
  const [id, setId] = useState(athlete ?? '');
  const connect = () =>
    save.mutate(
      { name, key, athlete: id },
      {
        onSuccess: () => {
          setKey('');
          setEditing(false);
          showSnackbar({ message: `${title} is connected.` });
          if (name !== 'coach') sync.mutate();
        },
      },
    );
  return (
    <Card
      title={title}
      value={connected ? 'Connected ✓' : undefined}
      about={about}
      testID={`health-key-${name}`}>
      {connected && status ? <ThemedText type="hint">{status}</ThemedText> : null}
      {editing ? (
        <View style={styles.form}>
          <Field
            label="Key"
            value={key}
            onChangeText={setKey}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={2000}
            testID={`health-key-${name}-field`}
          />
          {athlete !== undefined ? (
            <Field
              label="Athlete ID, only if it is not yours"
              value={id}
              onChangeText={setId}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="i12345"
              testID={`health-key-${name}-athlete`}
            />
          ) : null}
          {save.isError ? (
            <FormError
              message={serviceMessage(save.error, title)}
              testID={`health-key-${name}-error`}
            />
          ) : null}
          <PrimaryButton
            label={save.isPending ? 'Checking…' : 'Connect'}
            disabled={key.trim() === '' || save.isPending}
            onPress={connect}
            testID={`health-key-${name}-save`}
          />
          <TextButton
            label="Where is my key?"
            align="start"
            onPress={() => void openBrowserAsync(page)}
            testID={`health-key-${name}-page`}
          />
        </View>
      ) : (
        <View style={styles.actions}>
          <TextButton
            label={connected ? 'Change key' : 'Connect'}
            align="start"
            onPress={() => setEditing(true)}
            testID={`health-key-${name}-edit`}
          />
          {connected ? (
            <TextButton
              label="Disconnect"
              align="start"
              destructive
              disabled={save.isPending}
              onPress={() => save.mutate({ name, key: '' })}
              testID={`health-key-${name}-remove`}
            />
          ) : null}
        </View>
      )}
    </Card>
  );
}

/** Which model the coach is; the newest large one unless the user picks another. */
function CoachModel({ data }: { data: HealthData }) {
  const models = useCoachModels(true).data ?? [];
  const set = useSetPrefs();
  if (models.length < 2) return null;
  return (
    <Card title="Coach’s model" testID="health-coach-model">
      <Chips
        label="Coach’s model"
        options={[
          { value: 'newest', label: 'Newest' },
          ...models.map((model) => ({ value: model.id, label: model.name })),
        ]}
        value={data.prefs.coachModel || 'newest'}
        onChange={(value) => set.mutate({ coachModel: value === 'newest' ? '' : value })}
        idPrefix="health-model"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.four },
});
