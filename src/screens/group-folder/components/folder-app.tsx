import type { Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton, type AppMenu } from '@/components/app-button';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Layout } from '@/constants/theme';
import type { HiveModule } from '@/modules/registry';

type Props = {
  app: HiveModule;
  onOpen: (app: HiveModule, href?: Href) => void;
  onCustomize: () => void;
  onMenu: (menu: AppMenu) => void;
};

/** One app in an open group folder: its icon with the name under it. A tap opens the app. */
export function FolderApp({ app, onOpen, onCustomize, onMenu }: Props) {
  return (
    <AppButton
      title={app.title}
      onOpen={() => onOpen(app)}
      quickActions={app.quickActions}
      onQuickAction={(action) => onOpen(app, action.href)}
      onCustomize={onCustomize}
      onMenu={onMenu}
      style={styles.app}
      testID={`group-open-${app.id}`}>
      <View style={styles.content}>
        <AppIcon tint={app.tint} icon={app.icon} testID={`group-folder-icon-${app.id}`} />
        {/* Wraps under the icon at large text sizes; never cut off. */}
        <ThemedText type="tileLabel" style={styles.label}>
          {app.title}
        </ThemedText>
      </View>
    </AppButton>
  );
}

const styles = StyleSheet.create({
  app: {
    width: Layout.icon.card.size,
  },
  content: {
    alignItems: 'center',
    gap: Layout.folder.labelGap,
  },
  label: {
    alignSelf: 'stretch',
    textAlign: 'center',
  },
});
