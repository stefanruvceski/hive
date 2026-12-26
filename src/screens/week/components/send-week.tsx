import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, MultiChips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { shareText } from '@/components/ui/share-text';
import { Spacing } from '@/constants/theme';
import { findPatterns, weekMessage, type WeekReport } from '@/utils/week-report';

import type { WeekApp } from '../use-week-reports';

type Props = {
  week: string;
  /** The week still runs. */
  open: boolean;
  parts: readonly { app: WeekApp; report: WeekReport }[];
  /**
   * Kept by the screen: this group is gone while another week is read, and an app the user took out
   * must not be back in the message after that.
   */
  picked: Picked;
  onPick: (picked: Picked) => void;
  note: string;
  onNote: (note: string) => void;
};

/** Whether an app goes along, by its id, where the user said so. */
export type Picked = Readonly<Record<string, boolean>>;

/**
 * The week as a message for the Claude app. An app that can be locked (money, documents) goes
 * along only when the user picks it.
 */
export function SendWeek({ week, open, parts, picked, onPick, note, onNote }: Props) {
  const sends = (app: WeekApp) => picked[app.id] ?? app.lockable !== true;
  const chosen = parts.filter(({ app }) => sends(app));

  const send = () =>
    shareText(
      weekMessage({
        week,
        open,
        parts: chosen.map(({ app, report }) => ({ title: app.title, lines: report.lines })),
        patterns: findPatterns(chosen.map(({ app, report }) => ({ app: app.id, report }))),
        note,
      }),
    );

  return (
    <Group title="Talk it over with Claude">
      <MultiChips
        label="Apps to send"
        options={parts.map(({ app }) => ({ value: app.id, label: app.title }))}
        value={chosen.map(({ app }) => app.id)}
        onToggle={(id) => {
          const part = parts.find(({ app }) => app.id === id);
          if (part) onPick({ ...picked, [id]: !sends(part.app) });
        }}
        idPrefix="week-send"
      />
      <Field
        label="How was it for you?"
        value={note}
        onChangeText={onNote}
        placeholder="Optional, in any language"
        multiline
        maxLength={2000}
        testID="week-note"
      />
      <View style={styles.send}>
        <PrimaryButton
          label="Send to Claude"
          disabled={chosen.length === 0}
          onPress={send}
          testID="week-send"
        />
        <ThemedText type="footnote">
          Only the lines above from the apps you pick, and your note. Never your name.
        </ThemedText>
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({ send: { gap: Spacing.two, paddingVertical: Spacing.two } });
