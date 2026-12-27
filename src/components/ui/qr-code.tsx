import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BarcodeColors } from '@/constants/theme';
import { gridPath, type QrGrid } from '@/utils/qr';

/** The empty edge a scanner needs around the code, in cells. */
const QUIET = 4;

type Props = { grid: QrGrid; testID: string };

/**
 * A QR code as wide as its parent. Put it on `BarcodeColors.paper` in both color schemes. One path:
 * a code is hundreds of runs, and one native shape draws far faster than hundreds of `Rect` views.
 */
export function QrCode({ grid, testID }: Props) {
  const side = grid.size + 2 * QUIET;
  return (
    <Svg viewBox={`0 0 ${side} ${side}`} style={styles.code}>
      <Path d={gridPath(grid, QUIET)} fill={BarcodeColors.ink} testID={testID} />
    </Svg>
  );
}

const styles = StyleSheet.create({ code: { width: '100%', aspectRatio: 1 } });
