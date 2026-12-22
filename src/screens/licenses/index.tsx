import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassCard } from '@/components/ui/glass-card';
import { ModuleScreen } from '@/components/ui/module-screen';
import { Layout, Spacing } from '@/constants/theme';

import { holders, type LicenseId, licenseTexts } from './licenses';

const texts = Object.keys(licenseTexts) as LicenseId[];

/** The open-source packages Hive is built with, whose they are, and their licences. */
export function Licenses() {
  return (
    <ModuleScreen title="Licences" id="licenses">
      <ThemedText type="hint" style={styles.inset}>
        Hive is built with these open-source packages. Thank you to everyone who made them.
      </ThemedText>
      {holders.map(({ copyright, packages }) => (
        <GlassCard key={copyright} style={styles.card} testID={`licenses-${packages[0]?.name}`}>
          <ThemedText type="footnote">{copyright}</ThemedText>
          {packages.map(({ name, license }) => (
            <ThemedText key={name} type="body">{`${name} (${license})`}</ThemedText>
          ))}
        </GlassCard>
      ))}
      {texts.map((id) => (
        <GlassCard key={id} style={styles.card} testID={`licenses-text-${id}`}>
          <ThemedText type="section" role="heading">
            {id}
          </ThemedText>
          <ThemedText type="footnote">{licenseTexts[id]}</ThemedText>
        </GlassCard>
      ))}
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.one,
  },
  inset: {
    marginHorizontal: Layout.listRow.paddingHorizontal,
  },
});
