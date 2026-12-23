import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { thumbs } from '../exercises/thumbs';

const { thumb } = Layout.health;

/** The still picture of an exercise; own exercises without a look-alike get a dumbbell. */
export function ExerciseThumb({ id, small = false }: { id: string | null; small?: boolean }) {
  const theme = useTheme();
  const picture = id ? thumbs[id] : undefined;
  const size = small ? thumb.small : thumb.size;
  return (
    <View
      aria-hidden
      style={[styles.thumb, { width: size, height: size, backgroundColor: theme.segmentTrack }]}>
      {picture ? (
        <Image
          source={picture}
          contentFit="cover"
          recyclingKey={id}
          transition={120}
          style={styles.picture}
        />
      ) : (
        <Icon
          name={{ ios: 'dumbbell', android: 'fitness_center', web: 'fitness_center' }}
          size={size / 3}
          tintColor={theme.textTertiary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: {
    borderRadius: thumb.radius,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  picture: StyleSheet.absoluteFill,
});
