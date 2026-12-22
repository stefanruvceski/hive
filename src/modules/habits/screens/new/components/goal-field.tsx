import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeDecimal, numberToField } from '@/utils/amount';

import { type Goal, aggregations, goalProblem } from '../../../domain/goal';

type Props = {
  /** The goal, or undefined for a plain yes/no habit. */
  value: Goal | undefined;
  onChange: (goal: Goal | undefined) => void;
  /** A habit to quit: its target is a limit. The switch shows only with a handler. */
  quit?: boolean;
  onQuitChange?: (quit: boolean) => void;
  /** On the field; its parts are `${testID}-unit`, `-target` and `-aggregation`. */
  testID: string;
};

const emptyGoal: Goal = { unit: '', target: 0, aggregation: 'sum' };

/** Measure a habit by an amount: what it counts, a daily target, and how amounts roll up. */
export function GoalField({ value, onChange, quit = false, onQuitChange, testID }: Props) {
  const theme = useTheme();
  // What was typed, kept as text so "2." or "" survive until the number is complete.
  const [targetText, setTargetText] = useState(
    value && (value.target > 0 || quit) ? numberToField(value.target) : '',
  );
  const problem = value ? goalProblem(value, quit) : null;
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.controlBorder }];

  return (
    <View style={styles.field}>
      {onQuitChange && (
        <View>
          <View style={styles.switchRow}>
            <ThemedText>Quit habit</ThemedText>
            <ToggleSwitch
              value={quit}
              onValueChange={onQuitChange}
              label="Quit habit"
              testID={`${testID}-quit`}
            />
          </View>
          <ThemedText type="footnote" themeColor="textSecondary">
            {quit && value
              ? 'A day counts when you stay at or under your limit.'
              : 'Something to stop doing: tick the days you held out.'}
          </ThemedText>
        </View>
      )}
      <View style={styles.switchRow}>
        <ThemedText>Measure an amount</ThemedText>
        <ToggleSwitch
          value={value !== undefined}
          onValueChange={(on) => {
            // A fresh goal starts at 0, so the box must not keep showing the old target.
            setTargetText('');
            onChange(on ? emptyGoal : undefined);
          }}
          label="Measure an amount"
          testID={`${testID}-switch`}
        />
      </View>
      {value && (
        <>
          <View style={styles.inputs}>
            <TextInput
              value={value.unit}
              onChangeText={(unit) => onChange({ ...value, unit })}
              placeholder="Unit, e.g. glasses"
              placeholderTextColor={theme.textQuaternary}
              selectionColor={theme.accent}
              cursorColor={theme.accent}
              aria-label="Unit"
              autoCapitalize="none"
              style={[...inputStyle, styles.unit]}
              maxLength={20}
              testID={`${testID}-unit`}
            />
            <TextInput
              value={targetText}
              onChangeText={(text) => {
                setTargetText(text);
                const target = Number(normalizeDecimal(text));
                onChange({ ...value, target: Number.isFinite(target) ? target : 0 });
              }}
              placeholder={quit ? 'Daily limit' : 'Daily target'}
              placeholderTextColor={theme.textQuaternary}
              selectionColor={theme.accent}
              cursorColor={theme.accent}
              aria-label={quit ? 'Daily limit' : 'Daily target'}
              keyboardType="decimal-pad"
              style={[...inputStyle, styles.target]}
              maxLength={10}
              testID={`${testID}-target`}
            />
          </View>
          {problem ? (
            <ThemedText type="footnote" themeColor="danger" testID={`${testID}-problem`}>
              {problem}
            </ThemedText>
          ) : value.target === 0 ? (
            <ThemedText type="footnote" themeColor="textSecondary" testID={`${testID}-zero`}>
              {`The limit is 0: a day counts when you log 0 ${value.unit.trim()}.`}
            </ThemedText>
          ) : null}
          <SegmentedControl
            label="Combine amounts"
            options={aggregations}
            value={value.aggregation}
            onChange={(aggregation) => onChange({ ...value, aggregation })}
            testID={`${testID}-aggregation`}
          />
          <ThemedText type="footnote" themeColor="textSecondary">
            {"How the days add up to a week and a month on the habit's page."}
          </ThemedText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.three,
  },
  switchRow: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputs: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  // ThemedText's `row` type (17, system font); a TextInput can't use ThemedText.
  input: {
    minHeight: Layout.minTouchAndroid,
    borderWidth: 1,
    borderRadius: Layout.listRow.icon.radius,
    paddingHorizontal: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 17,
  },
  unit: {
    flex: 3,
  },
  target: {
    flex: 2,
  },
});
