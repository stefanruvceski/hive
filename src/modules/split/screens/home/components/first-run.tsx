import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Layout } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { baseCurrency, currencies } from '@/utils/amount';

import { useAddPartner } from '../../../data/queries';
import { saveErrorText } from '../../../domain/errors';

/** No group yet: the one question that gets Split going. */
export function FirstRun({ onReady }: { onReady: (groupId: string) => void }) {
  const add = useAddPartner();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<string>(baseCurrency);
  const [error, setError] = useState<string | null>(null);
  const guard = useSubmitGuard();
  const start = () => {
    if (!name.trim()) return setError('Enter their name.');
    setError(null);
    guard((release) =>
      add.mutate(
        { name, currency },
        {
          onSuccess: onReady,
          onError: (e) => {
            release();
            setError(saveErrorText(e));
          },
        },
      ),
    );
  };
  return (
    <View style={styles.first} testID="split-first-run">
      <ThemedText type="headline" role="heading">
        Who do you share costs with?
      </ThemedText>
      <ThemedText themeColor="textSecondary">
        Add what each of you pays, split it any way you like, and see who owes whom. More people and
        groups (a trip, a flat) can come later.
      </ThemedText>
      <Group>
        <Field
          label="Their name"
          value={name}
          onChangeText={setName}
          placeholder="Name"
          autoCapitalize="words"
          returnKeyType="done"
          testID="split-first-name"
        />
      </Group>
      <Group title="Currency">
        <Chips
          label="Currency"
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={setCurrency}
          idPrefix="split-first-currency"
        />
      </Group>
      {/* By the button that was pressed, where the eye is. */}
      {error ? <FormError message={error} testID="split-first-error" /> : null}
      <PrimaryButton
        label="Start"
        onPress={start}
        disabled={add.isPending}
        testID="split-first-start"
      />
    </View>
  );
}

const styles = StyleSheet.create({ first: { gap: Layout.sectionGap } });
