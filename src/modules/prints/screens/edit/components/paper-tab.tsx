import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Group } from '@/components/ui/form-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StepButton } from '@/components/ui/step-button';
import { Spacing } from '@/constants/theme';

import { finishes, type PaperId, paperIds } from '../../../data/schema';
import { finishText } from '../../../domain/job-text';
import { papers } from '../../../domain/papers';
import type { Sheet } from '../../../domain/sheet';
import type { ChangeSheet } from '../use-sheet';

/** One cassette of postcards. */
const MAX_COPIES = 18;

const paperOptions = paperIds.map((id) => ({ value: id, label: papers[id].label }));
const finishOptions = finishes.map((id) => ({ value: id, label: finishText[id] }));
const wayOptions = [
  { value: 'upright', label: 'Upright' },
  { value: 'sideways', label: 'Sideways' },
] as const;

type Props = {
  sheet: Sheet;
  /** What the printer says it has. */
  loaded: PaperId | null;
  copies: number;
  onCopies: (copies: number) => void;
  onChange: ChangeSheet;
};

/** What it is printed on, and how many times. */
export function PaperTab({ sheet, loaded, copies, onCopies, onChange }: Props) {
  const { paper, finish, sideways } = sheet;
  return (
    <View style={styles.tab}>
      <Group title="Paper">
        <Chips
          label="Paper"
          options={paperOptions}
          value={paper}
          onChange={(next) => onChange((s) => ({ ...s, paper: next }))}
          idPrefix="prints-edit-paper"
        />
        {loaded && loaded !== paper ? (
          <ThemedText type="footnote" themeColor="danger" testID="prints-edit-other-paper">
            {`The printer has ${papers[loaded].label} loaded.`}
          </ThemedText>
        ) : null}
        {papers[paper].tried ? null : (
          <ThemedText type="footnote" themeColor="textSecondary" testID="prints-edit-untried">
            Not tried on this paper yet: a little more or less may be cut off at the edges.
          </ThemedText>
        )}
      </Group>
      <SegmentedControl
        label="Sheet"
        options={wayOptions}
        value={sideways ? 'sideways' : 'upright'}
        onChange={(way) => onChange((s) => ({ ...s, sideways: way === 'sideways' }))}
        testID="prints-edit-way"
      />
      <SegmentedControl
        label="Edge of the paper"
        options={finishOptions}
        value={finish}
        onChange={(next) => onChange((s) => ({ ...s, finish: next }))}
        testID="prints-edit-finish"
      />
      <Group title="Copies">
        <View style={styles.steps}>
          <StepButton
            label="Fewer copies"
            glyph="−"
            disabled={copies <= 1}
            onPress={() => onCopies(copies - 1)}
            testID="prints-edit-fewer"
          />
          <ThemedText type="headline" aria-live="polite" testID="prints-edit-copies">
            {copies}
          </ThemedText>
          <StepButton
            label="More copies"
            glyph="+"
            disabled={copies >= MAX_COPIES}
            onPress={() => onCopies(copies + 1)}
            testID="prints-edit-more"
          />
        </View>
      </Group>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.three },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
