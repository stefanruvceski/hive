import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FormError } from '@/components/ui/form-error';
import { Field, Group } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { serviceMessage } from '@/lib/service-error';

import { RESET_WORD, useFactoryReset } from '../../../data/reset-queries';
import type { FeederStatus } from '../../../data/status';

/** The last thing on the last screen, and it has to be typed: nothing else in Hive leads here. */
export function ResetGroup({ status }: { status: FeederStatus }) {
  const reset = useFactoryReset();
  const guard = useSubmitGuard();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const close = () => {
    setOpen(false);
    setTyped('');
    reset.reset();
  };
  return (
    <Group title="Factory reset">
      <TextButton
        label="Reset the feeder…"
        align="start"
        destructive
        onPress={() => setOpen(true)}
        testID="feeder-reset"
      />
      <BottomSheet visible={open} onClose={close} id="feeder-reset">
        <ThemedText type="headline" role="heading">
          Reset the feeder?
        </ThemedText>
        <ThemedText type="hint">
          This probably removes the whole schedule and the Wi-Fi connection. The cat then gets no
          food until you set the feeder up again in the Tuya app. It can’t be undone.
        </ThemedText>
        <Field
          label={`Type ${RESET_WORD} to go on`}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={10}
          testID="feeder-reset-word"
        />
        {status.online ? null : (
          <ThemedText type="hint">The feeder is offline, so it can’t be reset now.</ThemedText>
        )}
        {reset.isError ? (
          <FormError message={serviceMessage(reset.error, 'Tuya')} testID="feeder-reset-error" />
        ) : null}
        <PrimaryButton
          label={reset.isPending ? 'Sending…' : 'Reset the feeder'}
          disabled={typed !== RESET_WORD || !status.online || reset.isPending}
          onPress={() =>
            guard((release) =>
              reset.mutate(typed, {
                onSuccess: (state) => {
                  close();
                  showSnackbar(
                    state === 'sent'
                      ? { message: 'The reset was sent. Set the feeder up in the Tuya app.' }
                      : {
                          message: 'Hive doesn’t know whether the feeder got this. Look at it.',
                          tone: 'error',
                        },
                  );
                },
                onSettled: release,
              }),
            )
          }
          testID="feeder-reset-send"
        />
        <TextButton label="Cancel" onPress={close} testID="feeder-reset-cancel" />
      </BottomSheet>
    </Group>
  );
}
