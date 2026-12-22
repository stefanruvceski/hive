import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassButton } from '@/components/ui/glass-button';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

import { HabitsContent } from './habits-content';
import { addHabit, openArchived, openBackup, openHistory, openMood, openReminders } from './links';
import { useArchivedHabits } from '../../data/queries';

/** Habits' entry screen: the habits grouped by part of the day. Header as in Settings. */
export function HabitsHome() {
  return (
    <Wallpaper style={styles.container} testID="habits-screen">
      {/* No bottom edge: the list scrolls to the screen edge and clears the home indicator with
          padding instead (review-lessons L-004). */}
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <HabitsHeader />
        <HabitsContent />
      </SafeAreaView>
    </Wallpaper>
  );
}

/** Back, and what is used every day; the rest is in the "more" menu. */
function HabitsHeader() {
  const hasArchived = (useArchivedHabits().data?.length ?? 0) > 0;
  return (
    <View style={styles.header}>
      <GlassButton
        icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
        label="Back"
        onPress={() => goBack()}
        testID="habits-back"
      />
      <View style={styles.actions}>
        <GlassButton
          icon={{ ios: 'face.smiling', android: 'mood', web: 'mood' }}
          label="Mood"
          onPress={openMood}
          testID="habits-mood-open"
        />
        <GlassButton
          icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
          label="History"
          onPress={openHistory}
          testID="habits-history"
        />
        <GlassButton
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Add habit"
          onPress={addHabit}
          testID="habits-add"
        />
        <OverflowMenu
          label="More"
          items={[
            {
              label: 'Reminders',
              icon: { ios: 'bell', android: 'notifications', web: 'notifications' },
              onPress: openReminders,
              testID: 'habits-reminders-link',
            },
            ...(hasArchived
              ? [
                  {
                    label: 'Archived habits',
                    icon: { ios: 'archivebox', android: 'archive', web: 'archive' } as const,
                    onPress: openArchived,
                    testID: 'habits-archived-link',
                  },
                ]
              : []),
            {
              label: 'Backup',
              icon: { ios: 'square.and.arrow.up', android: 'backup', web: 'backup' },
              onPress: openBackup,
              testID: 'habits-backup-link',
            },
          ]}
          testID="habits-more"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
