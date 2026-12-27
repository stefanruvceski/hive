import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { AppTints, type AppTint, Fonts, ThemeColor } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

// Type scale from docs/design/tokens.md on the system font. Sizes scale with the system text size;
// never cap them (agent-rules/12 §3).
type TextType =
  | 'date'
  | 'title'
  | 'section'
  | 'headline'
  | 'number'
  | 'body'
  | 'groupLabel'
  | 'row'
  | 'listHeader'
  | 'footnote'
  | 'segment'
  | 'segmentSelected'
  | 'stateTitle'
  | 'stateBody'
  | 'button'
  | 'tileLabel'
  | 'code'
  | 'rowCode'
  | 'hint'
  | 'action'
  | 'pill'
  | 'pillRegular'
  | 'label'
  | 'eyebrow'
  | 'widgetTitle'
  | 'figure'
  | 'unit'
  | 'detail'
  | 'item';

export type ThemedTextProps = TextProps & {
  type?: TextType;
  themeColor?: ThemeColor;
  /** An app's color instead of a theme color (a Today widget's label). Wins over `themeColor`. */
  tint?: AppTint;
};

const defaultColor: Partial<Record<TextType, ThemeColor>> = {
  date: 'textTertiary',
  groupLabel: 'textQuaternary',
  stateBody: 'textTertiary',
  listHeader: 'textQuaternary',
  footnote: 'textQuaternary',
  tileLabel: 'textSecondary',
  hint: 'textTertiary',
  eyebrow: 'textTertiary',
  unit: 'textTertiary',
  detail: 'textSecondary',
};

export function ThemedText({ style, type = 'row', themeColor, tint, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const scheme = useThemeName();
  const color = tint ? AppTints[tint][scheme] : theme[themeColor ?? defaultColor[type] ?? 'text'];

  return <Text style={[styles.base, { color }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  // RN Text defaults to flexShrink: 0, which lets text in a row overflow its parent.
  base: {
    flexShrink: 1,
    fontFamily: Fonts.sans,
  },
  /** Date line above the screen title. */
  date: {
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  /** Screen title. */
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: 700,
  },
  /** Section title ("Today"). */
  section: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: 600,
  },
  /** Widget headline. */
  headline: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: 700,
  },
  /** Widget big number. */
  number: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: 700,
  },
  /** Body text and labels in cards. */
  body: {
    fontSize: 13,
  },
  /** Group name under a card. */
  groupLabel: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: 500,
    letterSpacing: 0.1,
  },
  /** List rows (Settings, sheets). */
  row: {
    fontSize: 17,
  },
  /** Header above a Settings list group. */
  listHeader: {
    fontSize: 15,
    fontWeight: 600,
  },
  /** Explanation under a Settings list group. */
  footnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  /** Segmented control option, and the chosen one. */
  segment: {
    fontSize: 15,
  },
  segmentSelected: {
    fontSize: 15,
    fontWeight: 600,
  },
  /** Empty-state title (docs/design/canvas/Empty.dc.html). */
  stateTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: 700,
  },
  /** Empty-state description. */
  stateBody: {
    fontSize: 15,
    lineHeight: 21,
  },
  /** Primary button label. */
  button: {
    fontSize: 16,
    fontWeight: 600,
  },
  /** An app's name under its icon (group folder). */
  tileLabel: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: 500,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 13,
  },
  /** Hash or id as a list-row value (Settings → About). */
  rowCode: {
    fontFamily: Fonts.mono,
    fontSize: 15,
  },
  /** Explanation under a screen title (Customize Home). */
  hint: {
    fontSize: 14,
    lineHeight: 19,
  },
  /** Outlined or dashed action ("Move Habits here", "+ New group"). */
  action: {
    fontSize: 15,
    fontWeight: 600,
  },
  /** Pill button in an action bar (Pin), and its quieter sibling (Hide). */
  pill: {
    fontSize: 14,
    fontWeight: 600,
  },
  pillRegular: {
    fontSize: 14,
  },
  /** A Today widget's app name, over its content. */
  label: {
    fontSize: 13,
    fontWeight: 600,
  },
  /** A Today widget's small line above its headline, saying what the value is. */
  eyebrow: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 600,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  /** A Today widget's headline in words. */
  widgetTitle: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: 700,
    letterSpacing: -0.2,
  },
  /** A Today widget's headline that is a number or a time. */
  figure: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: 700,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  /** A figure's unit, and the count beside a widget's progress ring. */
  unit: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 600,
    fontVariant: ['tabular-nums'],
  },
  /** The quiet line under a Today widget's headline. */
  detail: {
    fontSize: 12,
    lineHeight: 16,
  },
  /** One thing still to do in a Today widget. */
  item: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
  },
});
