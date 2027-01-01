import Svg, { Path } from 'react-native-svg';

import { BombColors } from '@/constants/theme';

import { blotPath, type Drawing, SHAPE } from '../../../domain/bomb-shapes';

type Props = {
  drawing: Drawing;
  size: number;
  /** What the drawing is painted with, and what its holes show. */
  ink?: string;
  paper?: string;
  testID?: string;
};

/** A drawing of the bomb game, from the same outlines the manual's pages are painted with. */
export function ShapeView({
  drawing,
  size,
  ink = BombColors.ink,
  paper = BombColors.key,
  testID,
}: Props) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${SHAPE} ${SHAPE}`} testID={testID}>
      {drawing.map((blot, at) => (
        // The blots of a drawing never change places.
        <Path key={at} d={blotPath(blot)} fill={blot.ink ? ink : paper} />
      ))}
    </Svg>
  );
}
