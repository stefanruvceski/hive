import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { LoadingState } from '@/components/ui/loading-state';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** A drawing Hive made, 3 to 4; nothing while it is being drawn. */
  uri: string | undefined;
  alt: string;
  testID: string;
};

/** A drawing in ink, on white paper also in dark mode. */
export function PaperPicture({ uri, alt, testID }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.paper, { backgroundColor: theme.photoPaper }]} testID={testID}>
      {uri ? (
        <Image
          source={{ uri }}
          contentFit="contain"
          // The next version may draw it better, under the same name.
          cachePolicy="none"
          alt={alt}
          style={styles.picture}
        />
      ) : (
        <LoadingState testID={`${testID}-loading`} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    alignSelf: 'center',
    justifyContent: 'center',
    width: Layout.health.page.width,
    height: Layout.health.page.height,
    borderRadius: Layout.health.page.radius,
    overflow: 'hidden',
  },
  picture: StyleSheet.absoluteFill,
});
