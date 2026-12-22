import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { BarcodeColors, Spacing } from '@/constants/theme';

import { type BarcodeModules, encode } from '../../domain/barcodes';
import { type CardFormat, formatLabel, isDrawable } from '../../domain/card-format';

type Props = { number: string; format: CardFormat; testID: string };

const QUIET = 10;
const BAR_HEIGHT = 60;
/** Height of the bars on the card's screen, in points. */
const CODE_HEIGHT = 140;
/** Longer codes than this get bars too thin for a till across a phone: full screen turns them. */
const LONG_MODULES = 120;

/** Runs of dark modules as [start, length] pairs. */
function runs(cells: readonly boolean[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  cells.forEach((dark, i) => {
    if (dark && start < 0) start = i;
    if (!dark && start >= 0) {
      out.push([start, i - start]);
      start = -1;
    }
  });
  if (start >= 0) out.push([start, cells.length - start]);
  return out;
}

/** A filled w×h box at (x, y) as path commands. */
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;

/**
 * Every dark run as one path: a QR code is hundreds of runs, and one native shape draws far
 * faster than hundreds of `Rect` views.
 */
function Drawing({ code, height = CODE_HEIGHT }: { code: BarcodeModules; height?: number }) {
  if (code.kind === 'bars') {
    const width = code.modules.length + 2 * QUIET;
    const bars = runs([...code.modules].map((m) => m === '1'));
    const d = bars.map(([x, w]) => box(x + QUIET, 0, w, BAR_HEIGHT)).join('');
    return (
      <Svg
        viewBox={`0 0 ${width} ${BAR_HEIGHT}`}
        style={[styles.bars, { height }]}
        preserveAspectRatio="none">
        <Path d={d} fill={BarcodeColors.ink} testID="barcode-path" />
      </Svg>
    );
  }
  const side = code.size + 2 * 4;
  let d = '';
  for (let row = 0; row < code.size; row += 1) {
    const line = code.cells.slice(row * code.size, (row + 1) * code.size);
    for (const [x, w] of runs(line)) d += box(x + 4, row + 4, w, 1);
  }
  return (
    <Svg viewBox={`0 0 ${side} ${side}`} style={styles.grid}>
      <Path d={d} fill={BarcodeColors.ink} testID="barcode-path" />
    </Svg>
  );
}

/** The code drawn large on white (a scanner needs black on white in both color schemes). */
export function BarcodeView({ number, format, testID }: Props) {
  const code = encode(number, format);
  return (
    <View
      style={styles.white}
      testID={testID}
      accessible
      role="img"
      aria-label={code ? `${formatLabel(format)} code` : undefined}>
      {code ? (
        <Drawing code={code} />
      ) : (
        <ThemedText style={styles.error}>
          {isDrawable(format)
            ? "This number can't be drawn."
            : `Hive can't draw ${formatLabel(format)} codes yet. Show the number, or the card itself.`}
        </ThemedText>
      )}
    </View>
  );
}

/**
 * The code alone over the whole screen, as large as it gets; a long one is turned on its side,
 * where its bars are widest. A tap anywhere closes it.
 */
export function FullScreenCode({
  number,
  format,
  onClose,
}: Omit<Props, 'testID'> & { onClose: () => void }) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const code = encode(number, format);
  if (!code) return null;
  const width = window.width - insets.left - insets.right - 2 * Spacing.three;
  const height = window.height - insets.top - insets.bottom - 2 * Spacing.three;
  const turned = code.kind === 'bars' && code.modules.length > LONG_MODULES && height > width;
  const along = turned ? height : code.kind === 'bars' ? width : Math.min(width, height);
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <Pressable
        role="button"
        aria-label="Close full screen"
        onPress={onClose}
        style={styles.fullScreen}
        testID="wallet-code-full-screen">
        <View style={[{ width: along }, turned && styles.turned]}>
          <Drawing code={code} height={Math.min(width, height) * 0.6} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BarcodeColors.paper,
  },
  turned: { transform: [{ rotate: '90deg' }] },
  white: {
    backgroundColor: BarcodeColors.paper,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    alignItems: 'center',
  },
  bars: { width: '100%' },
  grid: { width: '100%', aspectRatio: 1 },
  // On the fixed white card, whatever the scheme.
  error: { textAlign: 'center', color: BarcodeColors.ink },
});
