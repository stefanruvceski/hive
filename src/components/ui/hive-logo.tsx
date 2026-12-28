import { useId } from 'react';
import Svg, {
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  type GProps,
} from 'react-native-svg';

import { Layout } from '@/constants/theme';
import type { LogoId } from '@/utils/logos';

import drawings from '../../../assets/logo.json';

const { size: SIDE, back } = drawings;
/** A gap belongs to the shape after it: that much is kept free around it (the beehive's door). */
type Shape = { colors: string[]; line: number[]; d: string; gap?: string };
const shapesOf: Record<LogoId, Shape[]> = drawings.logos;
/** An app icon shows the drawing without this much of every side, and so does the tile. */
const EDGE = 18;
const TILE = SIDE - 2 * EDGE;
/** The tile's radius as a share of its side. */
export const logoCorner = back.corner;

/** SVG ids are global on some renderers, so two logos on one screen must not share them. */
const useSvgId = () => `logo-${useId().replace(/:/g, '')}`;

/** A logo without its tile, for use inside another `Svg`; `side` wide, its middle at 0, 0. */
export function HiveMark({ logo, side, ...rest }: { logo: LogoId; side: number } & GProps) {
  const id = useSvgId();
  const shapes = shapesOf[logo];
  return (
    <G {...rest}>
      <Defs>
        {shapes.map(({ colors, line: [x1, y1, x2, y2] }, index) => (
          <LinearGradient
            key={index}
            id={`${id}-${index}`}
            gradientUnits="userSpaceOnUse"
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}>
            {colors.map((color, stop) => (
              <Stop key={stop} offset={stop / (colors.length - 1)} stopColor={color} />
            ))}
          </LinearGradient>
        ))}
      </Defs>
      <G transform={`scale(${side / TILE}) translate(${-SIDE / 2} ${-SIDE / 2})`}>
        {shapes.map(({ d, gap }, index) => (
          <G key={index}>
            {gap ? <Path d={gap} fill={back.gap} /> : null}
            <Path d={d} fill={`url(#${id}-${index})`} />
          </G>
        ))}
      </G>
    </G>
  );
}

/**
 * One of Hive's logos as on the app icon, the same in both color schemes. It always stands beside a
 * name, so a screen reader skips it. Drawn from assets/logo.json, like the icons.
 */
export function HiveLogo({ logo, size = Layout.logo.size }: { logo: LogoId; size?: number }) {
  const id = useSvgId();
  const tile = { x: EDGE, y: EDGE, width: TILE, height: TILE, rx: TILE * logoCorner };
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${EDGE} ${EDGE} ${TILE} ${TILE}`}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      testID={`hive-logo-${logo}`}>
      <Defs>
        <LinearGradient id={`${id}-back`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={back.from} />
          <Stop offset="1" stopColor={back.to} />
        </LinearGradient>
        <RadialGradient
          id={`${id}-glow`}
          gradientUnits="userSpaceOnUse"
          cx={SIDE / 2}
          cy={SIDE / 2}
          r={back.glowRadius}>
          <Stop offset="0" stopColor={back.glow} stopOpacity={back.glowOpacity} />
          <Stop offset="1" stopColor={back.glow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect {...tile} fill={`url(#${id}-back)`} />
      <Rect {...tile} fill={`url(#${id}-glow)`} />
      <HiveMark logo={logo} side={TILE} x={SIDE / 2} y={SIDE / 2} />
    </Svg>
  );
}
