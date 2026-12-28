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

import logo from '../../../assets/logo.json';

const { size: SIDE, back, cells } = logo;
/** An app icon shows the drawing without this much of every side, and so does the tile. */
const EDGE = 18;
const TILE = SIDE - 2 * EDGE;

/** SVG ids are global on some renderers, so two logos on one screen must not share them. */
const useSvgId = () => `logo-${useId().replace(/:/g, '')}`;

/** The honeycomb without its tile, for use inside another `Svg`; `side` wide, its middle at 0, 0. */
export function HiveComb({ side, ...rest }: { side: number } & GProps) {
  const id = useSvgId();
  return (
    <G {...rest}>
      <Defs>
        {cells.map(({ from, to }, index) => (
          <LinearGradient key={index} id={`${id}-${index}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        ))}
      </Defs>
      <G transform={`scale(${side / TILE}) translate(${-SIDE / 2} ${-SIDE / 2})`}>
        {cells.map(({ d }, index) => (
          <Path key={index} d={d} fill={`url(#${id}-${index})`} />
        ))}
      </G>
    </G>
  );
}

/**
 * Hive's logo as on the app icon, the same in both color schemes. It always stands beside the name,
 * so a screen reader skips it. Drawn from assets/logo.json, like the icons (`pnpm logo:render`).
 */
export function HiveLogo({ size = Layout.logo.size }: { size?: number }) {
  const id = useSvgId();
  const tile = { x: EDGE, y: EDGE, width: TILE, height: TILE, rx: TILE * Layout.logo.corner };
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${EDGE} ${EDGE} ${TILE} ${TILE}`}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      testID="hive-logo">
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
      <HiveComb side={TILE} x={SIDE / 2} y={SIDE / 2} />
    </Svg>
  );
}
