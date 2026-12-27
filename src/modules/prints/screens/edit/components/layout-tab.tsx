import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips } from '@/components/ui/form-fields';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { countLabel } from '@/utils/plural';

import { ToolSlider } from './tool-slider';
import { layoutOf } from '../../../domain/arrange';
import {
  type Arrangement,
  idSizeIds,
  idSizes,
  limits,
  repeatCounts,
  type Sheet,
  sheetColorIds,
  sheetColors,
  toFree,
} from '../../../domain/sheet';
import { type TemplateId, templates, templatesFor } from '../../../domain/templates';
import type { ChangeSheet } from '../use-sheet';

export const colorOptions = sheetColorIds.map((value) => ({
  value,
  label: sheetColors[value].label,
}));

const kinds = [
  { value: 'template', label: 'Collage' },
  { value: 'repeat', label: 'Repeat' },
  { value: 'id', label: 'ID photo' },
  { value: 'free', label: 'Free' },
] as const satisfies { value: Arrangement['kind']; label: string }[];

const repeatOptions = repeatCounts.map((count) => ({
  value: String(count),
  label: `${count} times`,
}));
const idOptions = idSizeIds.map((value) => ({
  value,
  label: idSizes[value].label,
}));

type Props = {
  sheet: Sheet;
  /** Repeated, and made an ID photo. */
  selected: string;
  onChange: ChangeSheet;
};

/** How the sheet is divided, and what is between the photos. */
export function LayoutTab({ sheet, selected, onChange }: Props) {
  const { arrangement } = sheet;
  const alone = sheet.photos.length === 1;
  const arrange = (next: Arrangement) => onChange((s) => ({ ...s, arrangement: next }));

  const choose = (kind: Arrangement['kind']) => {
    if (kind === arrangement.kind) return;
    switch (kind) {
      case 'template':
        return arrange({ kind, id: templatesFor(sheet.photos.length)[0] ?? 'one' });
      case 'repeat':
        return arrange({ kind, count: 4, photo: selected });
      case 'id':
        return arrange({ kind, size: '35x45', photo: selected });
      case 'free':
        return onChange(toFree);
    }
  };
  const share = (key: 'gap' | 'edge' | 'corners') => ({
    value: Math.round((sheet[key] / limits[key]) * 100),
    onChange: (value: number) =>
      onChange((s) => ({ ...s, [key]: (value / 100) * limits[key] }), key),
    testID: `prints-edit-${key}`,
  });

  return (
    <View style={styles.tab}>
      <Chips
        label="Layout"
        options={kinds.map((kind) =>
          alone && kind.value === 'template' ? { ...kind, label: 'One photo' } : kind,
        )}
        value={arrangement.kind}
        onChange={choose}
        idPrefix="prints-edit-layout"
      />
      {arrangement.kind === 'template' && !alone ? (
        <View style={styles.templates} role="radiogroup" aria-label="Template">
          {templatesFor(sheet.photos.length).map((id, i) => (
            <TemplateButton
              key={id}
              id={id}
              label={`Template ${i + 1}`}
              selected={id === arrangement.id}
              onPress={() => arrange({ kind: 'template', id })}
            />
          ))}
        </View>
      ) : null}
      {arrangement.kind === 'repeat' ? (
        <Chips
          label="How many times"
          options={repeatOptions}
          value={String(arrangement.count)}
          onChange={(value) =>
            arrange({
              ...arrangement,
              count: repeatCounts.find((count) => String(count) === value) ?? arrangement.count,
              photo: selected,
            })
          }
          idPrefix="prints-edit-repeat"
        />
      ) : null}
      {arrangement.kind === 'id' ? (
        <>
          <Chips
            label="Size"
            options={idOptions}
            value={arrangement.size}
            onChange={(size) => arrange({ ...arrangement, size, photo: selected })}
            idPrefix="prints-edit-id"
          />
          <ThemedText type="footnote" themeColor="textSecondary" testID="prints-edit-id-note">
            {`${countLabel(layoutOf(sheet).slots.length, 'photo')} with lines to cut along. Check the size your office asks for.`}
          </ThemedText>
        </>
      ) : (
        <>
          {arrangement.kind === 'free' ? null : <ToolSlider label="Gap" {...share('gap')} />}
          <ToolSlider
            label={arrangement.kind === 'free' ? 'White frame' : 'Edge'}
            {...share('edge')}
          />
          <ToolSlider label="Round corners" {...share('corners')} />
          <Chips
            label="Background"
            options={colorOptions}
            value={sheet.background}
            onChange={(background) => onChange((s) => ({ ...s, background }))}
            idPrefix="prints-edit-background"
          />
        </>
      )}
    </View>
  );
}

function TemplateButton({
  id,
  label,
  selected,
  onPress,
}: {
  id: TemplateId;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onPress={onPress}
      style={[styles.template, { borderColor: selected ? theme.accent : theme.controlBorder }]}
      testID={`prints-edit-template-${id}`}>
      {templates[id].map(({ x, y, width, height }) => (
        <View
          key={`${x}-${y}`}
          style={[
            styles.place,
            {
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              width: `${width * 100}%`,
              height: `${height * 100}%`,
              borderColor: theme.background,
              backgroundColor: selected ? theme.accent : theme.iconMuted,
            },
          ]}
        />
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.three },
  templates: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  template: {
    width: Layout.minTouchAndroid,
    height: 64,
    borderWidth: 2,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  place: { position: 'absolute', borderWidth: 1 },
});
