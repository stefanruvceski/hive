import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { HiveLogo } from '@/components/ui/hive-logo';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { canChangeAppIcon } from '@/lib/app-icon';
import { type LogoId, logos } from '@/utils/logos';

import { SettingsGroup } from './settings-group';

/** From ~1.5× text four names side by side break inside a word; two in a row fit (as SettingsRow). */
const WRAP_FONT_SCALE = 1.5;
const { size, corner, ring, offset, labelGap } = { ...Layout.logo, ...Layout.logo.choice };

type Props = { logo: LogoId; onChange: (logo: LogoId) => void };

/** Hive's logos side by side, a teal ring around the chosen one. */
export function LogoGroup({ logo, onChange }: Props) {
  const theme = useTheme();
  const two = useWindowDimensions().fontScale >= WRAP_FONT_SCALE;

  return (
    <SettingsGroup
      title="Logo"
      footnote={
        canChangeAppIcon()
          ? 'The icon on your phone changes when you leave Hive. If it disappears from the home screen, add it again from the list of apps.'
          : 'Shown inside Hive. The icon on your phone stays the same.'
      }
      padded
      testID="settings-logo-group">
      <View role="radiogroup" aria-label="Logo" style={styles.logos} testID="settings-logo">
        {logos.map(({ id, name }) => {
          const chosen = id === logo;
          return (
            <Pressable
              key={id}
              role="radio"
              aria-checked={chosen}
              aria-label={name}
              onPress={() => onChange(id)}
              style={[styles.choice, two && styles.wide]}
              testID={`settings-logo-${id}`}>
              {({ pressed }) => (
                <>
                  <View
                    style={[
                      styles.ring,
                      { borderColor: chosen ? theme.accentStrong : theme.clear },
                      pressed && styles.pressed,
                    ]}>
                    <HiveLogo logo={id} size={size} />
                  </View>
                  <ThemedText
                    type="tileLabel"
                    themeColor={chosen ? 'accentText' : 'textSecondary'}
                    style={styles.name}>
                    {name}
                  </ThemedText>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  logos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.three,
  },
  choice: {
    width: '25%',
    alignItems: 'center',
    gap: labelGap,
  },
  wide: {
    width: '50%',
  },
  ring: {
    borderWidth: ring,
    borderRadius: size * corner + offset + ring,
    padding: offset,
  },
  name: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
