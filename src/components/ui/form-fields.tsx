import type { ComponentRef, ReactNode, Ref } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PillRows } from '@/components/ui/pill-rows';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Form building blocks shared by the Money and Split screens (and any new module form).

/** A titled glass group, as in the Habits forms. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      {title ? (
        <ThemedText type="listHeader" role="heading">
          {title}
        </ThemedText>
      ) : null}
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.surface}>
        {children}
      </GlassSurface>
    </View>
  );
}

type FieldProps = Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'onEndEditing'
  | 'placeholder'
  | 'keyboardType'
  | 'autoCapitalize'
  | 'maxLength'
  | 'autoFocus'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'selectTextOnFocus'
  | 'autoCorrect'
  | 'onBlur'
  | 'multiline'
  | 'secureTextEntry'
> & {
  /** Shown above the input, so it is still there once something is typed. */
  label: string;
  /** What is wrong with this field, under it. */
  error?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  testID: string;
};

/** Longest text a field takes unless the caller sets its own `maxLength`. */
const FIELD_MAX_LENGTH = 200;

/** The small name above a field; the control under it carries the same words for screen readers. */
export function FieldLabel({ children }: { children: string }) {
  return (
    <ThemedText type="footnote" aria-hidden style={styles.fieldLabel}>
      {children}
    </ThemedText>
  );
}

/** A text field with its label above it and, when something is wrong, the reason under it. */
export function Field({
  label,
  error,
  inputRef,
  testID,
  multiline = false,
  maxLength = FIELD_MAX_LENGTH,
  ...rest
}: FieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <FieldLabel>{label}</FieldLabel>
      <TextInput
        ref={inputRef}
        aria-label={label}
        accessibilityHint={error}
        placeholderTextColor={theme.textQuaternary}
        selectionColor={theme.accent}
        testID={testID}
        multiline={multiline}
        maxLength={maxLength}
        style={[styles.input, multiline && styles.multiline, { color: theme.text }]}
        {...rest}
      />
      {error ? <FormError message={error} type="footnote" testID={`${testID}-error`} /> : null}
    </View>
  );
}

export type ChipOption<T extends string> = { value: T; label: string; disabled?: boolean };

type ChipProps = {
  role: 'radio' | 'checkbox';
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
  testID: string;
};

/** One pill; the chosen one is filled with the accent. */
function Chip({ role, label, selected, disabled, onPress, testID }: ChipProps) {
  const theme = useTheme();
  const ripple = useRipple();
  return (
    <Pressable
      role={role}
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={label}
      disabled={disabled}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      hitSlop={Spacing.one}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: theme.controlBorder },
        selected && { backgroundColor: theme.accent, borderColor: theme.accent },
        disabled && styles.disabled,
        pressFade(pressed),
      ]}>
      <ThemedText type="footnote" themeColor={selected ? 'onAccent' : 'text'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Choices in at most two rows, scrolling sideways past that; the chosen one is filled with the accent. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  idPrefix,
  label,
  disabled = false,
  maxRows,
}: {
  options: readonly ChipOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  idPrefix: string;
  /** What is being chosen ("Currency"): the group's name for screen readers. */
  label?: string;
  /** Turns every chip off; an option can also be off by itself. */
  disabled?: boolean;
  /** Rows before the chips scroll sideways (two unless said otherwise). */
  maxRows?: number;
}) {
  const pills = options.map((option) => ({
    key: option.value,
    node: (
      <Chip
        key={option.value}
        role="radio"
        label={option.label}
        selected={option.value === value}
        disabled={disabled || option.disabled === true}
        onPress={() => onChange(option.value)}
        testID={`${idPrefix}-${option.value}`}
      />
    ),
  }));
  return (
    // Not `accessible`: that would merge the chips into one element on iOS.
    <View style={styles.chips} role="radiogroup" aria-label={label}>
      <PillRows pills={pills} maxRows={maxRows} />
    </View>
  );
}

/** Several choices that can each be on or off (who shares an item); on ones are filled. */
export function MultiChips({
  options,
  value,
  onToggle,
  idPrefix,
  label,
  disabled = false,
}: {
  options: readonly ChipOption<string>[];
  value: readonly string[];
  onToggle: (value: string) => void;
  idPrefix: string;
  /** What is being chosen ("Shared by"): the group's name for screen readers. */
  label?: string;
  /** Turns every chip off; an option can also be off by itself. */
  disabled?: boolean;
}) {
  const pills = options.map((option) => ({
    key: option.value,
    node: (
      <Chip
        key={option.value}
        role="checkbox"
        label={option.label}
        selected={value.includes(option.value)}
        disabled={disabled || option.disabled === true}
        onPress={() => onToggle(option.value)}
        testID={`${idPrefix}-${option.value}`}
      />
    ),
  }));
  return (
    <View style={styles.chips} role="group" aria-label={label}>
      <PillRows pills={pills} />
    </View>
  );
}

/** A tappable row inside a group: a title, an optional value and a chevron. */
export function LinkRow({
  title,
  value,
  onPress,
  testID,
}: {
  title: string;
  value?: string;
  onPress: () => void;
  testID: string;
}) {
  const ripple = useRipple();
  return (
    <Pressable
      role="button"
      aria-label={value ? `${title}, ${value}` : title}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [styles.row, pressFade(pressed)]}>
      <ThemedText style={styles.rowTitle}>{title}</ThemedText>
      {value ? (
        <ThemedText themeColor="textTertiary" type="footnote" style={styles.rowValue}>
          {value}
        </ThemedText>
      ) : null}
      <ThemedText themeColor="textQuaternary" aria-hidden>
        ›
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: Layout.labelGap },
  surface: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  field: { paddingTop: Spacing.one },
  fieldLabel: { paddingTop: Spacing.one },
  multiline: { textAlignVertical: 'top', paddingVertical: Spacing.two },
  disabled: { opacity: 0.4 },
  input: {
    minHeight: Layout.minTouchAndroid,
    fontFamily: Fonts.sans,
    fontSize: 17,
  },
  chips: { paddingVertical: Spacing.one },
  chip: {
    minHeight: Layout.minTouch,
    paddingHorizontal: Spacing.three,
    borderRadius: Layout.minTouch / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowTitle: { flex: 1 },
  // A long value wraps beside the title instead of squeezing it out.
  rowValue: { maxWidth: '60%', textAlign: 'right' },
});
