import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Chips, Field } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { type BombLevel, bombLevels, levels } from '../../../domain/bomb';
import { MANUALS, manualNumber } from '../../../domain/bomb-manual';

const levelNames: Record<BombLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const choices = bombLevels.map((value) => ({ value, label: levelNames[value] }));

type Props = {
  /** The number as typed. */
  typed: string;
  onType: (typed: string) => void;
  /** Draws another number by lot. */
  onAnother: () => void;
  level: BombLevel;
  onLevel: (level: BombLevel) => void;
  /** How far the manual is, null when none is being made. */
  making: number | null;
  onMake: (number: number) => void;
  onCancel: () => void;
  onStart: (number: number) => void;
};

/** Before the bomb: which manual is on the table, and how hard it should be. */
export function Setup({
  typed,
  onType,
  onAnother,
  level,
  onLevel,
  making,
  onMake,
  onCancel,
  onStart,
}: Props) {
  const number = manualNumber(typed);
  const { puzzles, seconds, penalty } = levels[level];
  return (
    <>
      <ThemedText>
        One of you holds this phone and sees a bomb. The others hold the Picco with the manual.
        Nobody sees both, so talk: say what you see, hear what to do. Three mistakes or zero on the
        clock, and it goes off.
      </ThemedText>
      <Card
        title="The manual"
        about="Every number is another manual with other rules. The bomb plays by the number on the cover."
        testID="books-bomb-manual-card">
        <Field
          label="Manual number"
          value={typed}
          onChangeText={onType}
          keyboardType="number-pad"
          maxLength={3}
          error={number === null ? `A number from ${MANUALS.min} to ${MANUALS.max}.` : undefined}
          testID="books-bomb-number"
        />
        {making === null ? (
          <>
            <PrimaryButton
              label={number === null ? 'Put it on the Picco' : `Put manual ${number} on the Picco`}
              onPress={() => (number === null ? undefined : onMake(number))}
              disabled={number === null}
              testID="books-bomb-make"
            />
            <TextButton
              label="Another number"
              onPress={onAnother}
              align="center"
              testID="books-bomb-another"
            />
          </>
        ) : (
          <View style={styles.wait}>
            <LoadingState testID="books-bomb-making" />
            <ThemedText type="footnote">{`Making the manual… ${Math.round(making * 100)} %`}</ThemedText>
            <TextButton label="Cancel" onPress={onCancel} testID="books-bomb-cancel" />
          </View>
        )}
      </Card>
      <Card title="The bomb" testID="books-bomb-level-card">
        <Chips
          options={choices}
          value={level}
          onChange={onLevel}
          idPrefix="books-bomb-level"
          label="Level"
          maxRows={1}
        />
        <ThemedText type="hint" testID="books-bomb-about">
          {`${puzzles} puzzles in ${seconds / 60} minutes.${penalty > 0 ? ` A mistake also takes ${penalty} seconds.` : ''}`}
        </ThemedText>
      </Card>
      <PrimaryButton
        label={number === null ? 'Start' : `Start with manual ${number}`}
        onPress={() => (number === null ? undefined : onStart(number))}
        disabled={number === null || making !== null}
        testID="books-bomb-start"
      />
    </>
  );
}

const styles = StyleSheet.create({
  wait: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
});
