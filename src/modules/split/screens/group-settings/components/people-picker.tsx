import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type ChipOption, Field, Group, MultiChips } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

/** Who is in the group: people already known, and new ones by name. */
export function PeoplePicker({
  people,
  memberIds,
  onToggle,
  added,
  onRemoveAdded,
  typed,
  onTyped,
  onAdd,
  note,
}: {
  people: ChipOption<string>[];
  memberIds: readonly string[];
  onToggle: (id: string) => void;
  /** New people, by name. */
  added: readonly string[];
  onRemoveAdded: (index: number) => void;
  typed: string;
  onTyped: (text: string) => void;
  onAdd: () => void;
  /** Why the last name was not added. */
  note: string | null;
}) {
  return (
    <Group title="People">
      <ThemedText type="footnote" themeColor="textTertiary">
        You are always in your groups. People with expenses or payments here stay in.
      </ThemedText>
      {people.length > 0 ? (
        <MultiChips
          label="People"
          options={people}
          value={memberIds}
          onToggle={onToggle}
          idPrefix="split-group-settings-member"
        />
      ) : null}
      {added.map((name, i) => (
        <View key={name} style={styles.row}>
          <ThemedText style={styles.flex}>{`${name} (new)`}</ThemedText>
          <TextButton
            label={`Remove ${name}`}
            destructive
            onPress={() => onRemoveAdded(i)}
            testID={`split-group-settings-new-${i}-remove`}
          />
        </View>
      ))}
      <View style={styles.add}>
        <View style={styles.flex}>
          <Field
            label="Add a person"
            value={typed}
            onChangeText={onTyped}
            onSubmitEditing={onAdd}
            placeholder="Name"
            autoCapitalize="words"
            returnKeyType="done"
            error={note ?? undefined}
            testID="split-group-settings-new-name"
          />
        </View>
        <TextButton label="Add" onPress={onAdd} testID="split-group-settings-new-add" />
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  add: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
});
