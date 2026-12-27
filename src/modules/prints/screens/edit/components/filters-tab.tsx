import { StyleSheet, View } from 'react-native';

import { Chips } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { ToolSlider } from './tool-slider';
import { filterIds, filters, type Look } from '../../../domain/looks';
import { changePhoto, lookForAll, type SheetPhoto } from '../../../domain/sheet';
import type { ChangeSheet } from '../use-sheet';

const filterOptions = filterIds.map((value) => ({
  value,
  label: filters[value].label,
}));

/** A filter for the chosen photo, and how much of it. */
export function FiltersTab({
  photo: { id, look },
  several,
  onChange,
}: {
  photo: SheetPhoto;
  several: boolean;
  onChange: ChangeSheet;
}) {
  const set = (change: Partial<Look>, same?: string) =>
    onChange(
      (sheet) => changePhoto(sheet, id, (p) => ({ ...p, look: { ...p.look, ...change } })),
      same,
    );
  return (
    <View style={styles.tab}>
      <Chips
        label="Filter"
        options={filterOptions}
        value={look.filter}
        onChange={(filter) => set({ filter, strength: 100 })}
        idPrefix="prints-edit-filter"
        maxRows={3}
      />
      {look.filter === 'original' ? null : (
        <ToolSlider
          label="Strength"
          value={look.strength}
          shown={`${look.strength}%`}
          onChange={(strength) => set({ strength }, `${id}-strength`)}
          testID="prints-edit-strength"
        />
      )}
      {several ? (
        <TextButton
          label="Use on all photos"
          onPress={() => onChange((sheet) => lookForAll(sheet, look))}
          testID="prints-edit-filter-all"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ tab: { gap: Spacing.three } });
