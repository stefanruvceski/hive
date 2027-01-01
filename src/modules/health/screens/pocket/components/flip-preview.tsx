import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { LoadingState } from '@/components/ui/loading-state';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { usePocketDrawings } from '../../../data/pocket-queries';

/** About as fast as an e-reader turns its pages. */
const PAGE_MS = 400;

type Props = { figure: string | null; kg: number; name: string };

/** The drawings of one exercise, flipped through the way they will be on the reader. */
export function FlipPreview({ figure, kg, name }: Props) {
  const theme = useTheme();
  const still = useReducedMotion();
  const { data, isError } = usePocketDrawings(figure, kg);
  const [page, setPage] = useState(0);
  const count = data?.length ?? 0;
  useEffect(() => {
    if (still || count < 2) return;
    const timer = setInterval(() => setPage((now) => now + 1), PAGE_MS);
    return () => clearInterval(timer);
  }, [still, count]);
  if (figure === null || isError || data?.length === 0) {
    return <ThemedText type="hint">There is no drawing for this one, only the sets.</ThemedText>;
  }
  return (
    <View
      style={[styles.paper, { backgroundColor: theme.photoPaper }]}
      testID="health-pocket-preview">
      {data ? (
        // All of them at once, one visible: a picture that is swapped would flash.
        data.map((uri, index) => (
          <Image
            key={uri}
            source={{ uri }}
            contentFit="contain"
            alt={index === 0 ? `Drawing of ${name}` : undefined}
            style={[styles.page, { opacity: index === page % count ? 1 : 0 }]}
          />
        ))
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
