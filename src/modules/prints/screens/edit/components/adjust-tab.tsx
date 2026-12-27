import { StyleSheet, View } from 'react-native';

import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { ToolSlider } from './tool-slider';
import { type AdjustmentId, adjustments } from '../../../domain/looks';
import {
  changePhoto,
  limits,
  lookForAll,
  mirrorPhoto,
  resetPhoto,
  type SheetPhoto,
  turnPhoto,
} from '../../../domain/sheet';
import type { ChangeSheet } from '../use-sheet';

type Props = {
  photo: SheetPhoto;
  several: boolean;
  onChange: ChangeSheet;
  onAuto: () => void;
  autoBusy: boolean;
};

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

/** Light, color and direction of the chosen photo. */
export function AdjustTab({ photo, several, onChange, onAuto, autoBusy }: Props) {
  const { id, look, tilt } = photo;
  const edit = (change: (photo: SheetPhoto) => SheetPhoto, same?: string) =>
    onChange((sheet) => changePhoto(sheet, id, change), same);
  const adjust = (which: AdjustmentId, value: number) =>
    edit((p) => ({ ...p, look: { ...p.look, [which]: value } }), `${id}-${which}`);

  return (
    <View style={styles.tab}>
      <View style={styles.actions}>
        <TextButton label="Auto" onPress={onAuto} disabled={autoBusy} testID="prints-edit-auto" />
        <TextButton label="Turn" onPress={() => edit(turnPhoto)} testID="prints-edit-turn" />
        <TextButton label="Mirror" onPress={() => edit(mirrorPhoto)} testID="prints-edit-mirror" />
        <TextButton
          label="Reset"
          destructive
          onPress={() => edit(resetPhoto)}
          testID="prints-edit-reset"
        />
      </View>
      <ToolSlider
        label="Straighten"
        value={tilt}
        min={-limits.tilt}
        max={limits.tilt}
        shown={`${tilt}°`}
        onChange={(value) => edit((p) => ({ ...p, tilt: value }), `${id}-tilt`)}
        testID="prints-edit-tilt"
      />
      {adjustments.map((adjustment) => (
        <ToolSlider
          key={adjustment.id}
          label={adjustment.label}
          value={look[adjustment.id]}
          min={'min' in adjustment ? adjustment.min : -100}
          shown={signed(look[adjustment.id])}
          onChange={(value) => adjust(adjustment.id, value)}
          testID={`prints-edit-${adjustment.id}`}
        />
      ))}
      {several ? (
        <TextButton
          label="Use on all photos"
          onPress={() => onChange((sheet) => lookForAll(sheet, look))}
          testID="prints-edit-all"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.three },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
});
