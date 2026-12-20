import { type ReactNode, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { Layout, Spacing } from '@/constants/theme';

export type ScreenHeaderProps = {
  title: string;
  onBack: () => void;
  backTestID: string;
  titleTestID: string;
  /** Controls beside the title that change what it shows (previous / next month). */
  titleStart?: ReactNode;
  titleEnd?: ReactNode;
  /** An action at the end of the row (Save); the title stays centered on the screen. */
  trailing?: ReactNode;
};

/**
 * Header of a detail screen, the same on iOS and Android (Apple HIG navigation bar): the round Back
 * button at the start and a small title centered on the screen in the same row.
 */
export function ScreenHeader({
  title,
  onBack,
  backTestID,
  titleTestID,
  titleStart,
  titleEnd,
  trailing,
}: ScreenHeaderProps) {
  // Both sides are as wide as the wider one, so the title is centered on the screen. The trailing
  // side is measured, so one button, two buttons or a text action all keep the title centered.
  const [trailingWidth, setTrailingWidth] = useState(0);
  const side = Math.max(Layout.control.size, trailing ? trailingWidth : 0);
  const measure = (event: LayoutChangeEvent) => {
    const width = Math.ceil(event.nativeEvent.layout.width);
    if (width !== trailingWidth) setTrailingWidth(width);
  };
  return (
    <View style={styles.header}>
      <View style={{ minWidth: side }}>
        <GlassButton
          icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
          label="Back"
          onPress={onBack}
          testID={backTestID}
        />
      </View>
      <View style={styles.center}>
        {titleStart}
        <ThemedText type="section" role="heading" testID={titleTestID}>
          {title}
        </ThemedText>
        {titleEnd}
      </View>
      <View style={[styles.trailing, { minWidth: side }]}>
        <View style={styles.trailingContent} onLayout={measure}>
          {trailing}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.two,
    // The usual gap between the header and the content below it.
    paddingBottom: Layout.sectionGap,
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  trailing: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  trailingContent: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
});
