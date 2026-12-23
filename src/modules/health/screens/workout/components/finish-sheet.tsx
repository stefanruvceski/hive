import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { countLabel } from '@/utils/plural';

import { Stepper } from '../../../components/stepper';
import { useFinishSession } from '../../../data/session-queries';
import { type HealthData, planFor } from '../../../domain/health-data';
import { finishedSession } from '../../../domain/session-edit';
import type { Session } from '../../../domain/types';

const SAUNA_STEP = 5;

type Props = {
  visible: boolean;
  session: Session;
  data: HealthData;
  onClose: () => void;
  onFinished: () => void;
};

/** The last questions of a workout: the sauna, and anything worth remembering. */
export function FinishSheet({ visible, onClose, ...rest }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose} id="health-finish">
      {visible ? <FinishForm {...rest} /> : null}
    </BottomSheet>
  );
}

function FinishForm({ session, data, onFinished }: Omit<Props, 'visible' | 'onClose'>) {
  const finish = useFinishSession();
  const guard = useSubmitGuard();
  const planned = planFor(data, session.date)?.sauna ?? false;
  const [sauna, setSauna] = useState(session.saunaMinutes || (planned ? 20 : 0));
  const [note, setNote] = useState(session.note);
  const sets = session.exercises.flatMap((exercise) => exercise.sets);
  const left = sets.filter((set) => !set.done).length;
  const none = left === sets.length;

  return (
    <View style={styles.form}>
      <ThemedText type="stateTitle" role="heading">
        Finish workout
      </ThemedText>
      {left > 0 ? (
        <ThemedText type="hint" testID="health-finish-left">
          {none
            ? 'No set is ticked, so all of them count as done.'
            : `${countLabel(left, 'set')} not ticked will be left out.`}
        </ThemedText>
      ) : null}
      <Stepper
        title="Sauna"
        value={sauna === 0 ? 'None' : `${sauna} min`}
        canLess={sauna > 0}
        canMore={sauna < 120}
        onLess={() => setSauna(Math.max(0, sauna - SAUNA_STEP))}
        onMore={() => setSauna(sauna + SAUNA_STEP)}
        testID="health-finish-sauna"
      />
      <Field
        label="Note"
        value={note}
        onChangeText={setNote}
        placeholder="How did it feel?"
        multiline
        maxLength={1000}
        testID="health-finish-note"
      />
      {finish.isError ? (
        <FormError message="Could not be saved. Try again." testID="health-finish-error" />
      ) : null}
      <PrimaryButton
        label="Done"
        disabled={finish.isPending}
        onPress={() =>
          guard((release) =>
            finish.mutate(finishedSession({ ...session, saunaMinutes: sauna, note: note.trim() }), {
              onSuccess: onFinished,
              onError: release,
            }),
          )
        }
        testID="health-finish-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: Spacing.three } });
