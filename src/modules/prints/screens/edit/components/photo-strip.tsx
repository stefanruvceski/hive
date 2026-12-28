import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { GlassButton } from '@/components/ui/glass-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { PickedPhoto } from '../../../data/photo-files';
import type { Sheet } from '../../../domain/sheet';
import { MAX_PHOTOS } from '../../../domain/templates';

type Props = {
  sheet: Sheet;
  photos: readonly PickedPhoto[];
  selected: string | null;
  /** The next photo chosen trades places with the selected one. */
  swapping: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onAddFiles: () => void;
  onReplace: () => void;
  onSwap: () => void;
  onFront: () => void;
  onRemove: () => void;
};

/** The photos on the sheet, and what can be done with the chosen one. */
export function PhotoStrip({
  sheet,
  photos,
  selected,
  swapping,
  onSelect,
  onAdd,
  onAddFiles,
  onReplace,
  onSwap,
  onFront,
  onRemove,
}: Props) {
  const theme = useTheme();
  const several = sheet.photos.length > 1;
  const room = sheet.photos.length < MAX_PHOTOS;
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}>
        {sheet.photos.map(({ id }, i) => (
          <Pressable
            key={id}
            role="radio"
            aria-checked={id === selected}
            aria-label={`Photo ${i + 1} of ${sheet.photos.length}`}
            onPress={() => onSelect(id)}
            style={[
              styles.photo,
              { borderColor: id === selected ? theme.accent : theme.controlBorder },
            ]}
            testID={`prints-edit-photo-${i + 1}`}>
            <Image
              source={{ uri: photos.find((photo) => photo.id === id)?.preview }}
              contentFit="cover"
              style={styles.picture}
            />
          </Pressable>
        ))}
        {room ? (
          <GlassButton
            icon={{ ios: 'plus', android: 'add', web: 'add' }}
            label="Add photos"
            onPress={onAdd}
            testID="prints-edit-add"
          />
        ) : null}
      </ScrollView>
      <View style={styles.actions}>
        <TextButton label="Replace" onPress={onReplace} testID="prints-edit-replace" />
        {room ? (
          <TextButton label="Add from Files" onPress={onAddFiles} testID="prints-edit-add-files" />
        ) : null}
        {several ? (
          <>
            <TextButton
              label={swapping ? 'Tap the other one' : 'Swap'}
              onPress={onSwap}
              testID="prints-edit-swap"
            />
            {sheet.arrangement.kind === 'free' ? (
              <TextButton label="To front" onPress={onFront} testID="prints-edit-front" />
            ) : null}
            <TextButton label="Remove" destructive onPress={onRemove} testID="prints-edit-remove" />
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: Spacing.two, alignItems: 'center' },
  photo: {
    width: Layout.minTouchAndroid,
    height: Layout.minTouchAndroid,
    borderRadius: Spacing.two,
    borderWidth: 2,
    overflow: 'hidden',
  },
  picture: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
});
