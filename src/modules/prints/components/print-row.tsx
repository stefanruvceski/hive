import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { SwipeRow } from '@/components/ui/swipe-row';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import type { SwipeSide } from '@/utils/swipe';

import type { ListedPrint } from '../data/queries';
import { storedProblemText } from '../domain/errors';
import { isGoing, orderText, statusText } from '../domain/job-text';
import { localStamp } from '../domain/when';

type Props = {
  print: ListedPrint;
  /** Which of the row's buttons are showing; the list keeps one row open at a time. */
  open: SwipeSide | null;
  onOpenChange: (side: SwipeSide | null) => void;
  /** Puts it away, or back when it is in the archive. */
  onMove: () => void;
  onDelete: () => void;
  /** Under the row: what can be done while it prints. */
  children?: ReactNode;
};

/** One print: its picture, how it went and what was asked for. A tap opens it, a swipe tidies it. */
export function PrintRow({ print, open, onOpenChange, onMove, onDelete, children }: Props) {
  const theme = useTheme();
  const ripple = useRipple();
  const formatDate = useFormatDate();
  const { id, status, problem, archivedAt, picture } = print;
  const when = formatDate(localStamp(print.createdAt));
  return (
    // No blur: one per row of a scrolling list costs frames.
    <GlassSurface
      kind="glass"
      blur={false}
      radius={Layout.radius.row}
      style={styles.card}
      testID={`prints-job-${id}`}>
      <SwipeRow
        open={open}
        onOpenChange={onOpenChange}
        onEdit={onMove}
        onArchive={onDelete}
        editLabel={archivedAt ? 'Put back' : 'Archive'}
        editIcon={
          archivedAt
            ? { ios: 'arrow.uturn.backward', android: 'restore', web: 'restore' }
            : { ios: 'archivebox', android: 'archive', web: 'archive' }
        }
        archiveLabel="Delete"
        // One that is still going stays, so it can be followed and stopped.
        enabled={!isGoing(print)}
        name={`the print of ${when}`}
        testID={`prints-swipe-${id}`}>
        {(actions) => (
          <Pressable
            {...actions}
            role="button"
            onPress={() => router.push({ pathname: '/prints/job/[id]', params: { id } })}
            android_ripple={ripple}
            style={({ pressed }) => [styles.row, pressFade(pressed)]}
            testID={`prints-open-${id}`}>
            <View style={[styles.frame, { backgroundColor: theme.control }]}>
              {picture ? (
                <Image
                  source={{ uri: picture }}
                  recyclingKey={id}
                  contentFit="contain"
                  style={styles.picture}
                  testID={`prints-picture-${id}`}
                />
              ) : (
                <Icon
                  name={{ ios: 'printer', android: 'print', web: 'print' }}
                  size={Layout.control.glyph}
                  tintColor={theme.textSecondary}
                />
              )}
            </View>
            <View style={styles.text}>
              <ThemedText aria-live={isGoing(print) ? 'polite' : undefined}>
                {statusText[status]}
              </ThemedText>
              <ThemedText type="footnote" themeColor="textSecondary">
                {orderText(print)}
              </ThemedText>
              <ThemedText type="footnote" themeColor="textSecondary">
                {when}
              </ThemedText>
              {problem ? (
                <ThemedText type="footnote" themeColor="danger">
                  {storedProblemText(problem)}
                </ThemedText>
              ) : null}
              {status === 'unknown' ? (
                <ThemedText type="footnote" themeColor="textSecondary">
                  The connection was lost, so Hive does not know whether it was printed. Open it to
                  say so.
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        )}
      </SwipeRow>
      {children}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  frame: {
    width: Layout.minTouchAndroid + Spacing.three,
    height: Layout.minTouchAndroid + Spacing.four,
    borderRadius: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  picture: { width: '100%', height: '100%' },
  text: { flex: 1 },
});
