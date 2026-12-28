import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { ToggleTrack } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** From ~1.5× text a side-by-side value is too narrow; it stacks under the label (as `KeyValueRow`). */
const STACK_FONT_SCALE = 1.5;

type Props = {
  label: string;
  /** Teal icon tile before the label. Per-platform name (agent-rules/03 §6). */
  icon?: IconName;
  /** Value after the label. Wraps; a `code` value stays on one line, cut in the middle. */
  value?: string;
  /** `code` for hashes and ids (monospace, one line; on iOS a long press selects it to copy). */
  valueType?: 'row' | 'code';
  /** Label as a teal action ("Back Up Now") instead of plain text; `danger` in red. */
  action?: boolean | 'danger';
  /** Makes the whole row a button. */
  onPress?: () => void;
  /** Makes the whole row a switch. */
  toggle?: { value: boolean; onChange: (value: boolean) => void };
  /** Shown but not usable yet; content is dimmed, never the glass behind it. */
  disabled?: boolean;
  /** On the value text when there is one (what tests assert), else on the row. */
  testID: string;
};

/**
 * One Settings list row: optional icon tile, label, value or switch, 54 pt high. The value sits at
 * the end of the row and stacks under the label at accessibility text sizes. The whole row is the
 * button or the switch, so there is one target and one thing for a screen reader to stop at; a row
 * that does nothing is plain text, not a disabled button.
 */
export function SettingsRow({ toggle, onPress, disabled = false, ...rest }: Props) {
  const ripple = useRipple();
  const { label, value, testID } = rest;
  const rowTestID = value === undefined ? testID : `${testID}-row`;
  const name = value === undefined ? label : `${label}, ${value}`;
  const content = <RowContent {...rest} dimmed={disabled} toggled={toggle?.value} />;

  if (!toggle && !onPress) {
    return (
      <View style={styles.row} accessible aria-label={name} testID={rowTestID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      role={toggle ? 'switch' : 'button'}
      aria-checked={toggle?.value}
      aria-label={name}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPress={toggle ? () => toggle.onChange(!toggle.value) : onPress}
      android_ripple={ripple}
      style={({ pressed }) => [styles.row, pressFade(pressed)]}
      testID={rowTestID}>
      {content}
    </Pressable>
  );
}

type ContentProps = Pick<Props, 'label' | 'icon' | 'value' | 'valueType' | 'action' | 'testID'> & {
  dimmed: boolean;
  /** The switch's state; undefined for any other row. */
  toggled: boolean | undefined;
};

function RowContent({
  label,
  icon,
  value,
  valueType = 'row',
  action = false,
  dimmed,
  toggled,
  testID,
}: ContentProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;
  const code = valueType === 'code';

  return (
    <View style={[styles.content, dimmed && styles.disabled]}>
      {icon && (
        <View style={[styles.tile, { backgroundColor: theme.accentFill }]}>
          <Icon name={icon} size={Layout.listRow.icon.glyph} tintColor={theme.accentText} />
        </View>
      )}
      <View style={stacked ? styles.textStacked : styles.text}>
        <ThemedText
          themeColor={action === 'danger' ? 'danger' : action ? 'accentText' : 'text'}
          style={value !== undefined && !stacked && styles.labelBesideValue}>
          {label}
        </ThemedText>
        {value !== undefined && (
          <ThemedText
            type={code ? 'rowCode' : 'row'}
            themeColor="textTertiary"
            // Identifiers can't wrap usefully: one line, cut in the middle so both ends stay.
            numberOfLines={code ? 1 : undefined}
            ellipsizeMode="middle"
            // Android draws selectable text in as many lines as it needs and cuts off the second one.
            selectable={code && Platform.OS === 'ios'}
            style={!stacked && styles.valueAtEnd}
            testID={testID}>
            {value}
          </ThemedText>
        )}
      </View>
      {toggled !== undefined && <ToggleTrack value={toggled} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
    paddingVertical: Spacing.two,
  },
  tile: {
    width: Layout.listRow.icon.size,
    height: Layout.listRow.icon.size,
    borderRadius: Layout.listRow.icon.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
  },
  textStacked: {
    flex: 1,
    gap: Spacing.half,
  },
  // A short label keeps its width so the value, not the label, gives way (agent-rules/03 §2).
  labelBesideValue: {
    flexShrink: 0,
  },
  // Pushed to the row's end with a logical margin (no left/right, agent-rules/04).
  valueAtEnd: {
    marginStart: 'auto',
  },
  disabled: {
    opacity: 0.45,
  },
});
