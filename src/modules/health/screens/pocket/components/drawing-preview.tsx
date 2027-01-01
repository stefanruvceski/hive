import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { usePocketDrawing } from '../../../data/pocket-queries';

type Props = { figure: string | null; kg: number; name: string };

/** The page of one exercise as it will be on the reader: where it starts and where it ends. */
export function DrawingPreview({ figure, kg, name }: Props) {
  const theme = useTheme();
  const { data, isError, error, refetch } = usePocketDrawing(figure, kg);
  if (isError) {
    return (
      <ErrorState
        error={error}
        onRetry={() => void refetch()}
        testID="health-pocket-drawing-error"
      />
    );
  }
  if (figure === null || data === null) {
    return <ThemedText type="hint">There is no drawing for this one, only the sets.</ThemedText>;
  }
  return (
    <View
      style={[styles.paper, { backgroundColor: theme.photoPaper }]}
      testID="health-pocket-preview">
      {data ? (
        <Image
          source={{ uri: data }}
          contentFit="contain"
          // The next version may draw it better, under the same name.
          cachePolicy="none"
          alt={`${name}, where it starts and where it ends`}
          style={styles.page}
        />
      ) : (
        <LoadingState testID="health-pocket-drawing" />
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
  page: StyleSheet.absoluteFill,
});
