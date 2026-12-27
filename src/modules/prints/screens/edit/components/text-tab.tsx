import { StyleSheet, View } from 'react-native';

import { Chips, Field } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { formatDate } from '@/utils/format-date';

import { colorOptions } from './layout-tab';
import { ToolSlider } from './tool-slider';
import { captionLimits } from '../../../domain/caption';
import type { Caption } from '../../../domain/sheet';
import type { ChangeSheet } from '../use-sheet';

const placeOptions = [
  { value: 'top', label: 'Top' },
  { value: 'middle', label: 'Middle' },
  { value: 'bottom', label: 'Bottom' },
] as const satisfies { value: Caption['place']; label: string }[];

const plainCaption: Caption = { text: '', size: 0.07, ink: 'white', place: 'bottom' };
const { minSize, maxSize, length } = captionLimits;

/** A line or two on the sheet. */
export function TextTab({ caption, onChange }: { caption: Caption | null; onChange: ChangeSheet }) {
  const current = caption ?? plainCaption;
  const set = (change: Partial<Caption>, same?: string) =>
    onChange((sheet) => {
      const next = { ...(sheet.caption ?? plainCaption), ...change };
      return { ...sheet, caption: next.text === '' ? null : next };
    }, same);
  const today = formatDate(new Date());
  return (
    <View style={styles.tab}>
      <Field
        label="Text on the sheet"
        value={current.text}
        onChangeText={(text) => set({ text }, 'caption')}
        placeholder="Summer at the sea"
        maxLength={length}
        testID="prints-edit-caption"
      />
      <TextButton
        label="Add today’s date"
        align="start"
        onPress={() => set({ text: `${current.text} ${today}`.trim().slice(0, length) })}
        testID="prints-edit-caption-date"
      />
      {caption ? (
        <>
          <ToolSlider
            label="Size"
            value={Math.round(((caption.size - minSize) / (maxSize - minSize)) * 100)}
            onChange={(value) =>
              set({ size: minSize + (value / 100) * (maxSize - minSize) }, 'caption-size')
            }
            testID="prints-edit-caption-size"
          />
          <Chips
            label="Place"
            options={placeOptions}
            value={caption.place}
            onChange={(place) => set({ place })}
            idPrefix="prints-edit-caption-place"
          />
          <Chips
            label="Text color"
            options={colorOptions}
            value={caption.ink}
            onChange={(ink) => set({ ink })}
            idPrefix="prints-edit-caption-color"
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ tab: { gap: Spacing.three } });
