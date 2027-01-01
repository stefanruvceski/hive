/**
 * Hive's design tokens, from the approved design (docs/design/tokens.md and `renderVals()` in
 * docs/design/canvas/Main.dc.html). Change a value there first, then here.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    background: '#EEF2F5',
    text: '#0F172A',
    textSecondary: '#334155',
    textTertiary: '#475569',
    textQuaternary: '#475569',
    /** Cards and sheets. */
    glass: 'rgba(255,255,255,0.62)',
    glassBorder: 'rgba(15,23,42,0.07)',
    /** Round glass buttons and the Dock. */
    control: 'rgba(255,255,255,0.70)',
    controlBorder: 'rgba(15,23,42,0.10)',
    controlGlyph: '#1E293B',
    separator: 'rgba(15,23,42,0.08)',
    /** Fills: primary buttons, switches, active dot, selection ring. */
    accent: '#2DD4BF',
    /**
     * Teal that means something without text beside it (a switch that is on, the current page dot, a
     * selection ring): at least 3:1 on the background, which `accent` is not in light.
     */
    accentStrong: '#0F766E',
    /** Android's touch ripple on rows and chips. */
    ripple: 'rgba(15,23,42,0.10)',
    /** Teal text and icons (light needs the darker shade for contrast). */
    accentText: '#0D665F',
    /** Faint teal behind a list-row icon (Settings). */
    accentFill: 'rgba(45,212,191,0.22)',
    /** Segmented control: track, chosen segment fill and its border. */
    segmentTrack: 'rgba(15,23,42,0.06)',
    segmentSelected: 'rgba(45,212,191,0.22)',
    segmentSelectedBorder: '#0F766E',
    /** Switch: track when off, and the knob. */
    switchOff: 'rgba(15,23,42,0.18)',
    switchKnob: '#FFFFFF',
    /** Dock: capsule fill, its teal edge (also the Customize button's), the divider in it. */
    dock: 'rgba(255,255,255,0.72)',
    accentEdge: 'rgba(45,212,191,0.4)',
    divider: 'rgba(15,23,42,0.12)',
    /** Dashed outline of an empty app slot (empty Home). */
    dashedSlot: 'rgba(15,23,42,0.18)',
    onAccent: '#042F2A',
    danger: '#B91C1C',
    /** Group folder (GroupSheet.dc.html): the tint over the blurred Home behind an open folder. */
    folderDim: 'rgba(238,242,245,0.45)',
    /** The same where Home can't be blurred (Android: the folder is its own screen). */
    folderDimSolid: 'rgba(238,242,245,0.92)',
    /** No fill: a screen that shows the one under it (the folder's modal). */
    clear: 'transparent',
    /** Customize Home (Customize.dc.html): group name field, its border (also Hide's). */
    field: 'rgba(255,255,255,0.85)',
    fieldBorder: 'rgba(15,23,42,0.10)',
    /** Quiet icons: up / down chevrons, Cancel. */
    iconMuted: '#475569',
    /** The action bar for the selected app. */
    bar: 'rgba(255,255,255,0.78)',
    /** Border of a group that offers "Move <app> here". */
    accentTarget: 'rgba(45,212,191,0.53)',
    /** Today: a page dot that is not the current page (the current one is `accent`). */
    dotOff: 'rgba(15,23,42,0.2)',
    heat1: 'rgba(45,212,191,0.30)',
    heat2: 'rgba(45,212,191,0.55)',
    heat3: 'rgba(20,184,166,0.80)',
    heat4: '#0F766E',
    /** Photo paper under a print's preview: white in both themes, like the real one. */
    photoPaper: '#FFFFFF',
    /**
     * Ključ (Books): the two teams, a photo that is nobody's and the one that loses. The same in both
     * themes: they are the colors of a game, said aloud at the table.
     */
    keyBlack: '#0B0B0F',
    keyWhite: '#FFFFFF',
    keyNeutral: '#B9A47E',
    keyLoses: '#B91C1C',
  },
  dark: {
    background: '#0A0F1C',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textTertiary: '#A3AEC2',
    textQuaternary: '#A3AEC2',
    glass: 'rgba(17,26,46,0.52)',
    glassBorder: 'rgba(255,255,255,0.09)',
    control: 'rgba(255,255,255,0.08)',
    controlBorder: 'rgba(255,255,255,0.16)',
    controlGlyph: '#E2E8F0',
    separator: 'rgba(255,255,255,0.08)',
    accent: '#2DD4BF',
    accentStrong: '#2DD4BF',
    ripple: 'rgba(255,255,255,0.14)',
    accentText: '#2DD4BF',
    accentFill: 'rgba(45,212,191,0.16)',
    segmentTrack: 'rgba(10,15,28,0.45)',
    segmentSelected: 'rgba(45,212,191,0.18)',
    segmentSelectedBorder: 'rgba(45,212,191,0.55)',
    switchOff: '#334155',
    switchKnob: '#FFFFFF',
    dock: 'rgba(255,255,255,0.08)',
    accentEdge: 'rgba(45,212,191,0.4)',
    divider: 'rgba(255,255,255,0.16)',
    dashedSlot: 'rgba(255,255,255,0.18)',
    onAccent: '#042F2A',
    danger: '#F87171',
    folderDim: 'rgba(3,6,14,0.45)',
    folderDimSolid: 'rgba(10,15,28,0.92)',
    clear: 'transparent',
    field: 'rgba(10,15,28,0.45)',
    fieldBorder: 'rgba(255,255,255,0.12)',
    iconMuted: '#94A3B8',
    bar: 'rgba(19,27,46,0.72)',
    accentTarget: 'rgba(45,212,191,0.53)',
    dotOff: 'rgba(255,255,255,0.25)',
    /** Habits year heatmap: four steps of teal, from a few habits done to all of them. */
    heat1: 'rgba(45,212,191,0.28)',
    heat2: 'rgba(45,212,191,0.50)',
    heat3: 'rgba(45,212,191,0.75)',
    heat4: '#2DD4BF',
    photoPaper: '#FFFFFF',
    keyBlack: '#0B0B0F',
    keyWhite: '#FFFFFF',
    keyNeutral: '#B9A47E',
    keyLoses: '#B91C1C',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Gradients and shadows — not colors, so they stay out of `ThemeColor`. Read via `useThemeEffects()`. */
export const Effects = {
  light: {
    /** Five soft radial glows over `background`; fixed, does not scroll. */
    wallpaper:
      'radial-gradient(90% 26% at 0% 0%, rgba(45,212,191,0.32) 0%, rgba(45,212,191,0) 100%), radial-gradient(70% 22% at 100% 22%, rgba(251,191,36,0.24) 0%, rgba(251,191,36,0) 100%), radial-gradient(80% 26% at 0% 52%, rgba(45,212,191,0.22) 0%, rgba(45,212,191,0) 100%), radial-gradient(80% 26% at 100% 74%, rgba(139,92,246,0.16) 0%, rgba(139,92,246,0) 100%), radial-gradient(100% 26% at 40% 100%, rgba(45,212,191,0.24) 0%, rgba(45,212,191,0) 100%)',
    /** Thin top-edge highlight, drawn above the blur. */
    glassHighlight: 'inset 0 1px 0 rgba(255,255,255,0.9)',
    glassShadow: '0 8px 24px rgba(15,23,42,0.08)',
    controlHighlight: 'inset 0 1px 0 rgba(255,255,255,0.9)',
    controlShadow: '0 6px 18px rgba(15,23,42,0.10)',
    /** expo-blur tint: every tint adds a system layer, so use the thinnest; `glass`/`control` carry the color. */
    blurTint: 'systemUltraThinMaterialLight',
    /** App icon tile: tinted, not filled. */
    tile: 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%)',
    tileShadow: 'inset 0 1px 0 #FFFFFF, 0 3px 10px rgba(15,23,42,0.10)',
    /** Hex alpha appended to an app tint for the tile's 1 px border. */
    tileBorderAlpha: '33',
    /** Hex alpha appended to an app tint for a Today progress ring's track. */
    ringTrackAlpha: '2E',
    /** Hex alpha appended to an app tint for the square behind an emoji in a Today widget. */
    chipAlpha: '1F',
    switchKnobShadow: '0 2px 6px rgba(0,0,0,0.3)',
    dockHighlight: 'inset 0 1px 0 rgba(255,255,255,0.9)',
    dockShadow: '0 10px 30px rgba(15,23,42,0.15)',
    /** Customize's action bar. */
    barHighlight: 'inset 0 1px 0 #FFFFFF',
    barShadow: '0 10px 30px rgba(15,23,42,0.16)',
    /** Home: content fades under the fixed header and under the Dock. */
    scrimTop:
      'linear-gradient(180deg, rgba(238,242,245,0.78) 0%, rgba(238,242,245,0.6) 70%, rgba(238,242,245,0) 100%)',
    scrimBottom:
      'linear-gradient(0deg, rgba(238,242,245,0.92) 0%, rgba(238,242,245,0.55) 55%, rgba(238,242,245,0) 100%)',
  },
  dark: {
    wallpaper:
      'radial-gradient(90% 26% at 0% 0%, rgba(20,110,100,0.75) 0%, rgba(20,110,100,0) 100%), radial-gradient(70% 22% at 100% 22%, rgba(120,84,30,0.55) 0%, rgba(120,84,30,0) 100%), radial-gradient(80% 26% at 0% 52%, rgba(16,120,110,0.55) 0%, rgba(16,120,110,0) 100%), radial-gradient(80% 26% at 100% 74%, rgba(76,60,160,0.45) 0%, rgba(76,60,160,0) 100%), radial-gradient(100% 26% at 40% 100%, rgba(20,110,100,0.60) 0%, rgba(20,110,100,0) 100%)',
    glassHighlight: 'inset 0 1px 0 rgba(255,255,255,0.08)',
    glassShadow: '0 8px 24px rgba(0,0,0,0.25)',
    controlHighlight: 'inset 0 1px 0 rgba(255,255,255,0.28)',
    controlShadow: '0 6px 18px rgba(0,0,0,0.35)',
    blurTint: 'systemUltraThinMaterialDark',
    tile: 'linear-gradient(180deg, #1D2A47 0%, #111A2E 100%)',
    tileShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 10px rgba(0,0,0,0.45)',
    tileBorderAlpha: '45',
    ringTrackAlpha: '2E',
    chipAlpha: '24',
    switchKnobShadow: '0 2px 6px rgba(0,0,0,0.3)',
    dockHighlight: 'inset 0 1px 0 rgba(255,255,255,0.28)',
    dockShadow: '0 10px 30px rgba(0,0,0,0.5)',
    barHighlight: 'inset 0 1px 0 rgba(255,255,255,0.22)',
    barShadow: '0 10px 30px rgba(0,0,0,0.5)',
    scrimTop:
      'linear-gradient(180deg, rgba(10,15,28,0.70) 0%, rgba(10,15,28,0.55) 70%, rgba(10,15,28,0) 100%)',
    scrimBottom:
      'linear-gradient(0deg, rgba(10,15,28,0.92) 0%, rgba(10,15,28,0.55) 55%, rgba(10,15,28,0) 100%)',
  },
} as const;

/** App colors (icon glyph and tile border): lighter on dark, deeper on light. Never the accent teal. */
export const AppTints = {
  health: { dark: '#FB7185', light: '#E11D48' },
  habits: { dark: '#FBBF24', light: '#B45309' },
  money: { dark: '#34D399', light: '#047857' },
  wallet: { dark: '#60A5FA', light: '#2563EB' },
  invest: { dark: '#7DD3FC', light: '#0369A1' },
  books: { dark: '#FDBA74', light: '#C2410C' },
  drawify: { dark: '#C4B5FD', light: '#6D28D9' },
  music: { dark: '#F9A8D4', light: '#BE185D' },
  split: { dark: '#818CF8', light: '#4338CA' },
  feeder: { dark: '#BEF264', light: '#4D7C0F' },
  prints: { dark: '#E879F9', light: '#A21CAF' },
} as const;

export type AppTint = keyof typeof AppTints;

/**
 * Habits' own colors (Month grid, Year picker, the habit form). A habit stores a `key`; none stored
 * means one of the first eight, from its id. Lighter on dark, deeper on light. Never rename a key.
 */
export const HabitColors = [
  { key: 'teal', dark: '#2DD4BF', light: '#0F766E' },
  { key: 'blue', dark: '#60A5FA', light: '#2563EB' },
  { key: 'amber', dark: '#FBBF24', light: '#B45309' },
  { key: 'rose', dark: '#FB7185', light: '#E11D48' },
  { key: 'violet', dark: '#C4B5FD', light: '#6D28D9' },
  { key: 'sky', dark: '#38BDF8', light: '#0369A1' },
  { key: 'orange', dark: '#FB923C', light: '#C2410C' },
  { key: 'green', dark: '#4ADE80', light: '#15803D' },
  { key: 'pink', dark: '#F9A8D4', light: '#BE185D' },
  { key: 'lime', dark: '#BEF264', light: '#4D7C0F' },
  { key: 'indigo', dark: '#818CF8', light: '#4338CA' },
  { key: 'red', dark: '#F87171', light: '#B91C1C' },
  { key: 'cyan', dark: '#22D3EE', light: '#0E7490' },
  { key: 'fuchsia', dark: '#E879F9', light: '#A21CAF' },
] as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    mono: 'monospace',
  },
});

/**
 * The bomb game in Books: a toy with colors of its own in both schemes, like a board game. The wires are
 * told apart at the table by their names, so each is far from the others.
 */
export const BombColors = {
  ink: '#111827',
  key: '#F8FAFC',
  keyPressed: '#CBD5E1',
  panel: '#94A3B8',
  spark: '#F59E0B',
  burst: '#F97316',
  burstCore: '#FDE047',
  lampOn: '#FDE047',
  lampOff: '#475569',
  display: '#14532D',
  displayText: '#BBF7D0',
  wires: {
    red: '#EF4444',
    blue: '#3B82F6',
    yellow: '#FACC15',
    green: '#22C55E',
    white: '#FFFFFF',
    black: '#111827',
  },
} as const;

/** Barcodes are always black on white, whatever the color scheme: scanners need the contrast. */
export const BarcodeColors = { paper: '#FFFFFF', ink: '#000000' } as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Between the blocks of a screen, in every app: cards, groups, a day's list. Change it here only (#85). */
const sectionGap = Spacing.three;
/** Between a block's title and its card, in every app (#85). */
const labelGap = Spacing.two;

/** Sizes from the design. 13 · 65 · 13 · 65 · 13 = 169. */
export const Layout = {
  screenMargin: 20,
  sectionGap,
  labelGap,
  card: 169,
  /** Card padding = gap between icons in a card. */
  cardPadding: 13,
  gridGapAcross: 12,
  /**
   * The shell's own gaps differ a little from the apps' because the design draws them so; they are
   * written as a distance from the two shared gaps, so they move together with them (#85).
   */
  gridGapDown: sectionGap - 2,
  /** Group name sits this far below its card. */
  groupLabelGap: labelGap - 2,
  minTouch: 44,
  /** Android's minimum touch target (48 dp); design against it when one layout serves both. */
  minTouchAndroid: 48,
  /**
   * Settings list: row height, padding, gap between icon/label/value, icon tile. `controlPadding`
   * surrounds a lone control (segmented) in a group.
   */
  listRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    gap: 12,
    controlPadding: 12,
    icon: { size: 30, radius: 8, glyph: 16 },
    /** Width of the slot before a Habits row's title: an emoji or a to-do's check, so titles line up. */
    leading: 28,
  },
  /** Dragging a Habits row (#60): long press, lifted copy, insertion line, edge auto-scroll. */
  listDrag: {
    longPressMs: 350,
    liftScale: 1.03,
    liftOpacity: 0.95,
    sourceOpacity: 0.35,
    indicator: 3,
    edge: 80,
    scrollStep: 12,
    /** An empty part of the day shown as a drop place while a row is lifted. */
    emptyHeight: 54,
  },
  /** Segmented control (Settings): segment height and radius, track padding and radius. */
  segmented: { height: 38, radius: 19, trackPadding: 3, trackRadius: 22 },
  /** Switch (Settings): track, inner padding, knob. */
  switch: { width: 51, height: 31, padding: 2, knob: 27 },
  /** Home: gap between sections, scrim heights (top = under the header), Dock. */
  home: {
    sectionGap: sectionGap + 6,
    /** Side margin on a window too narrow for two full cards (320-374 dp); the cards shrink too. */
    narrowMargin: 12,
    /** The design's header sits 58 from the top of an 844 pt iPhone (47 pt safe area + 11). */
    headerTop: 11,
    /** One line of the header's date and title, for its height before it is measured. */
    header: { dateLine: 16, titleLine: 36 },
    scrimTopExtra: 10,
    scrimBottom: 150,
    /** Empty Home: description width, space kept free at the bottom, dashed slot outline. */
    emptyTextMaxWidth: 300,
    emptyBottom: 80,
    slotBorder: 1.5,
    /** The lock on the screen of a locked app. */
    lockGlyph: 44,
  },
  /**
   * Today (Main.dc.html, #33): gaps in the section, the heading's extra inset, widgets (label row,
   * progress ring, the spacer after the last), page dots (bar, current bar, touch area) and the
   * text size from which widgets go full width (LargeText.dc.html).
   */
  today: {
    gap: 10,
    headingInset: 4,
    /** At least this much between a widget's header row and its text block, which rests on the bottom. */
    widgetGap: 12,
    labelGap: 6,
    labelGlyph: 14,
    /** The progress ring at the end of the label row, `done/total` beside it. */
    ring: { size: 16, stroke: 3 },
    /** Between the ring and its count, and between the header's two ends. */
    inlineGap: 6,
    /** Between the rows of things still to do, and between that list and what is around it. */
    listGap: 6,
    /** Between an item's chip and its name. */
    itemGap: 7,
    /** The tinted square behind an item's emoji; it grows with the text size. */
    chip: { size: 18, radius: 6, padding: 2 },
    /** Between a widget's caption and the headline under it. */
    messageGap: 2,
    /** Between the headline and the line under it. */
    detailGap: 4,
    /** Between a figure and its unit. */
    unitGap: 4,
    endSpacer: 8,
    dot: { size: 6, activeWidth: 16, target: { width: 28, height: 20 }, gap: 2, slop: 14 },
    fullWidthAtFontScale: 1.3,
  },
  /** Books: covers are 2:3, wallpapers have the shape of the reader's screen (3:5). */
  books: {
    cover: { width: 48, height: 72, radius: 6 },
    largeCover: { width: 132, height: 198, radius: 10 },
    wallpaper: { aspectRatio: 3 / 5, radius: 14, columns: 2 },
    /** A page of a trick, in the shape its pictures have. */
    page: { width: 270, height: 360, radius: 10 },
    /** Ključ: the bar at the top of the board, a photo's corners, the ring of the team on turn. */
    key: { bar: 12, radius: 6, ring: 3, cover: 0.88 },
    /**
     * The bomb game: the drawing of the bomb, its clock, and what a thumb presses on it. A key is far
     * above the smallest touch target on purpose: the hand that presses it shakes.
     */
    bomb: {
      art: 116,
      burst: 220,
      clock: 52,
      name: 30,
      mark: 22,
      tab: 48,
      key: 76,
      keyText: 26,
      symbol: 96,
      face: 168,
      wire: { row: 56, height: 16, gap: 12 },
      lamp: 56,
      switch: { width: 64, height: 88, arrow: 44 },
      heart: 132,
      display: 44,
      answer: 44,
      radius: 18,
      border: 2,
    },
  },
  dock: {
    bottom: 28,
    /** Kept free beside the Dock; four pinned apps on a narrow phone shrink to fit. */
    sideMargin: 12,
    gap: 12,
    padding: { vertical: 10, end: 10, start: 14 },
    dividerHeight: 32,
    customize: 52,
    glyph: 22,
  },
  /**
   * Group folder (GroupSheet.dc.html): space between title, panel and Edit group; the panel's
   * padding; the app grid (four columns of card icons, fewer on narrow windows); Edit group.
   */
  folder: {
    gap: sectionGap + 4,
    padding: { vertical: 24, horizontal: 20 },
    columns: 4,
    minColumnGap: 12,
    rowGap: 18,
    labelGap: 6,
    edit: { paddingHorizontal: 16, gap: 8, glyph: 18 },
  },
  /**
   * Customize Home (Customize.dc.html): sections, the hint, group rows (name field and 48 pt
   * controls, #31), app tiles (selection ring, pin badge, hidden fade), Move here, New group and the
   * action bar for the selected app.
   */
  customize: {
    sectionGap: sectionGap - 2,
    hintMargin: 4,
    section: { paddingTop: 13, paddingHorizontal: 13, paddingBottom: 16, gap: 13, titleInset: 3 },
    /** `minWidth` (times the text size, up to `maxWidth`) is what a group's name asks for before its buttons wrap. */
    field: { radius: 14, paddingHorizontal: 14, minWidth: 140, maxWidth: 200 },
    rowGap: 2,
    controlGlyph: 18,
    headingGlyph: 15,
    /** Between the Dock heading's pin and its word. */
    titleGap: 6,
    ring: { width: 3, offset: 2 },
    badge: { size: 22, offset: 6, glyph: 12 },
    hiddenOpacity: 0.55,
    moveHere: { radius: 16, border: 1.5 },
    addGroup: { height: 54, border: 1.5 },
    bar: {
      inset: 16,
      radius: 32,
      padding: { vertical: 8, end: 8, start: 18 },
      gap: 8,
      button: { height: 42, paddingHorizontal: 16 },
      glyph: 16,
      /** Text this much larger than default stacks the name above the buttons. */
      stackAtFontScale: 1.5,
    },
    /** Drag and drop (#48, tokens.md): long press, lifted copy, drop bar, edge auto-scroll. */
    drag: {
      longPressMs: 350,
      liftScale: 1.06,
      liftOpacity: 0.92,
      sourceOpacity: 0.35,
      indicator: 3,
      indicatorGap: 6,
      outlineRadius: 12,
      edge: 80,
      scrollStep: 12,
      settleMs: 150,
      labelGap: 22,
    },
    /** Room under the last section so the action bar never covers it. */
    bottomRoom: 140,
  },
  /** Primary (accent-filled) button; `compact` is the 44 pt Done in Customize's header. */
  button: { height: 50, paddingHorizontal: 26, compact: { height: 44, paddingHorizontal: 22 } },
  /**
   * Health: the 3D figure on its screens, exercise pictures, rings, charts, the days of a week, a
   * set's row in a workout and the tab bar.
   */
  health: {
    figure: { hero: 380, workout: 270, card: 250 },
    thumb: { size: 72, radius: 14, small: 44 },
    ring: { size: 76, stroke: 9 },
    chart: { height: 132, spark: 48, line: 2, dot: 4, barGap: 2, barRadius: 4, label: 11 },
    night: { lane: 14, gap: 4 },
    day: { size: 34, border: 2 },
    set: { check: 48, value: 44, number: 22 },
    tabs: { height: 56, glyph: 22 },
    bar: 6,
    dot: 8,
    badge: { width: 104, emoji: 30 },
    /** A ready workout's card: the edge of the next one shows. */
    ready: 232,
    /** A page of the book for an e-reader, in the shape its drawings have. */
    page: { width: 225, height: 300, radius: 10 },
  },
  /** Round glass button (Settings, Close, Back). */
  control: { size: 44, glyph: 21 },
  icon: {
    card: { size: 65, radius: 17, glyph: 30 },
    dock: { size: 52, radius: 14, glyph: 26 },
    /** The small icons in a group card's fourth spot (2×2 in a 65 tile). */
    mini: { size: 30, radius: 8, glyph: 16 },
  },
  /**
   * Hive's logo beside its name. `choice`: the ones to choose from in Settings, the ring around the
   * chosen one, the name under each.
   */
  logo: { size: 52, choice: { size: 48, ring: 3, offset: 3, labelGap: 6 } },
  /** `row`: a mini-app's list rows and cards (Habits, Money, Wallet), squarer than Home's `list` so a one-line row reads as a card, not a pill. */
  radius: { card: 30, sheet: 38, list: 26, row: 16, dock: 34 },
} as const;

/** expo-blur intensity matching the design's `blur(22px)` (cards) and `blur(24px)` (controls). */
export const Blur = {
  glass: 40,
  control: 44,
  /** The Dock's `blur(28px)`. */
  dock: 50,
} as const;

export const MaxContentWidth = 800;

/** Bands on the bells, as on competition kettlebells. */
const bellColors: Record<number, string> = {
  8: '#F472B6',
  12: '#60A5FA',
  16: '#FACC15',
  20: '#A78BFA',
  24: '#4ADE80',
  28: '#FB923C',
  32: '#F87171',
};

/**
 * The 3D figure in Health: working muscles, iron, light. One set for both schemes on purpose, like a
 * photograph; the scene behind it is transparent.
 */
export const FigureColors = {
  main: '#E8203F',
  helping: '#F2913D',
  rim: '#BFE3FF',
  /** Rings of the eye: until this many degrees from its middle. */
  eye: [
    [10, '#0D0A09'],
    [23, '#6A4A33'],
    [25.5, '#33241B'],
  ] as const,
  eyeWhite: '#978D85',
  iron: '#262B36',
  steel: '#9AA3B2',
  pad: '#2B3447',
  mat: '#33506B',
  sun: '#FFF4E6',
  sky: '#A5DCFF',
  air: '#EEF1FF',
  ground: '#5A5560',
  bell: (kg: number) => bellColors[kg] ?? '#CBD5E1',
};

/**
 * Health's charts: the four sleep stages, checked for color blindness against the card in each
 * scheme (and drawn in their own lanes, so color is never the only sign).
 */
export const SleepColors = {
  dark: { awake: '#E8743B', light: '#2F9BD6', deep: '#4F5FE0', rem: '#D06ACB' },
  light: { awake: '#D9480F', light: '#0284C7', deep: '#4338CA', rem: '#C2339B' },
} as const;
