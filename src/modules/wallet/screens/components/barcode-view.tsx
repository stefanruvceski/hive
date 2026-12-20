import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { BarcodeColors, Spacing } from '@/constants/theme';

import { type BarcodeModules, encode } from '../../domain/barcodes';
import type { CardFormat } from '../../domain/card-format';

type Props = { number: string; format: CardFormat; testID: string };

const QUIET = 10;
const BAR_HEIGHT = 60;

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
function Drawing({ code }: { code: BarcodeModules }) {
  if (code.kind === 'bars') {
    const width = code.modules.length + 2 * QUIET;
    const bars = runs([...code.modules].map((m) => m === '1'));
    const d = bars.map(([x, w]) => box(x + QUIET, 0, w, BAR_HEIGHT)).join('');
    return (
      <Svg viewBox={`0 0 ${width} ${BAR_HEIGHT}`} style={styles.bars} preserveAspectRatio="none">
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
    <View style={styles.white} testID={testID}>
      {code ? (
        <Drawing code={code} />
      ) : (
        <ThemedText style={styles.error}>This number can&apos;t be drawn.</ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  white: {
    backgroundColor: BarcodeColors.paper,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    alignItems: 'center',
  },
  bars: { width: '100%', height: 140 },
  grid: { width: '100%', aspectRatio: 1 },
  // On the fixed white card, whatever the scheme.
  error: { textAlign: 'center', color: BarcodeColors.ink },
});
