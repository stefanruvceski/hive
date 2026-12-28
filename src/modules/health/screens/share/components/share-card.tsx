import type { ComponentRef, Ref } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Image as SvgImage,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text,
} from 'react-native-svg';

import { HiveMark } from '@/components/ui/hive-logo';
import { AppTints, Colors, Fonts, Layout } from '@/constants/theme';
import { useLogo } from '@/hooks/use-logo';

import { pictureSize } from '../../../data/share-picture';
import { linePath } from '../../../domain/chart';
import type { RoutePoint } from '../../../domain/intervals-parse';
import { mapCredit, routeMap, tileUrl } from '../../../domain/map-tiles';
import { formatDuration, sum } from '../../../domain/numbers';
import type { ShareStyle } from '../../../domain/prefs';
import type { ShareContent } from '../../../domain/share-content';

const { width: W, height: H } = pictureSize;
const M = 80;
const MAP = { top: 330, height: 560 };
const theme = Colors.dark;

type Props = {
  pictureRef: Ref<ComponentRef<typeof Svg>>;
  content: ShareContent;
  style: ShareStyle;
  route: readonly RoutePoint[] | null;
};

/** The picture itself, always dark, drawn once and used both as the preview and as the file. */
export function ShareCard({ pictureRef, content, style, route }: Props) {
  const window = useWindowDimensions();
  const logo = useLogo();
  const width = Math.min(window.width - 2 * Layout.screenMargin, 420);
  const tint = style.color === 'accent' ? theme.accent : AppTints[style.color].dark;
  const map = route ? routeMap(route, W - 2 * M, MAP.height, 70) : null;
  const tiles = style.map === 'streets' || style.map === 'satellite' ? style.map : null;
  const zones = style.zones ? content.zoneSeconds : [];
  const start = map?.points[0];
  const end = map?.points.at(-1);
  const bottom = zones.length > 0 ? H - 330 : H - 210;

  return (
    <Svg
      ref={pictureRef}
      width={width}
      height={(width * H) / W}
      viewBox={`0 0 ${W} ${H}`}
      style={styles.picture}
      role="img"
      aria-label={`${content.title}, ${content.over}. ${content.numbers.map(({ label, value }) => `${label} ${value}`).join(', ')}`}
      testID="health-share-picture">
      <Defs>
        <LinearGradient id="glow" x1="0" y1="0" x2="0.6" y2="1">
          <Stop offset="0" stopColor={tint} stopOpacity={0.38} />
          <Stop offset="0.55" stopColor={tint} stopOpacity={0.05} />
          <Stop offset="1" stopColor={tint} stopOpacity={0.16} />
        </LinearGradient>
        <ClipPath id="map">
          <Rect width={W - 2 * M} height={MAP.height} rx={48} />
        </ClipPath>
      </Defs>
      <Rect width={W} height={H} fill={theme.background} />
      <Rect width={W} height={H} fill="url(#glow)" />

      <Text {...text} x={M} y={130} fontSize={34} fill={theme.textSecondary}>
        {content.over}
      </Text>
      <Text {...text} x={M} y={222} fontSize={76} fontWeight="700" fill={theme.text}>
        {content.title.length > 24 ? `${content.title.slice(0, 23)}…` : content.title}
      </Text>

      {map ? (
        <G x={M} y={MAP.top}>
          <G clipPath="url(#map)">
            {tiles
              ? map.tiles.map((tile) => (
                  <SvgImage
                    key={`${tile.left}/${tile.top}`}
                    href={{ uri: tileUrl(tile, tiles) }}
                    x={tile.left}
                    y={tile.top}
                    // A hair larger, so no seam shows between two of them.
                    width={map.tileSize + 1}
                    height={map.tileSize + 1}
                    preserveAspectRatio="none"
                  />
                ))
              : null}
            <Path
              d={linePath(map.points)}
              fill="none"
              stroke={theme.background}
              strokeOpacity={0.6}
              strokeWidth={20}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <Path
              d={linePath(map.points)}
              fill="none"
              stroke={tint}
              strokeWidth={11}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {start ? <Circle cx={start.x} cy={start.y} r={14} fill={theme.text} /> : null}
            {end ? (
              <Circle
                cx={end.x}
                cy={end.y}
                r={14}
                fill={tint}
                stroke={theme.text}
                strokeWidth={6}
              />
            ) : null}
          </G>
          {tiles ? (
            <Text {...text} y={MAP.height + 32} fontSize={20} fill={theme.textTertiary}>
              {mapCredit[tiles]}
            </Text>
          ) : null}
        </G>
      ) : null}

      {content.lines.map((line, index) => (
        <G key={line.name} y={370 + index * 70}>
          <Text {...text} x={M} fontSize={40} fill={theme.textSecondary}>
            {line.name}
          </Text>
          <Text
            {...text}
            x={W - M}
            fontSize={40}
            fontWeight="700"
            textAnchor="end"
            fill={theme.text}>
            {line.amount}
          </Text>
        </G>
      ))}

      {style.numbers ? (
        map || content.lines.length > 0 ? (
          <NumbersRow numbers={content.numbers} y={bottom} />
        ) : (
          <NumbersBig numbers={content.numbers} tint={tint} />
        )
      ) : null}

      {zones.length > 0 ? <Zones seconds={zones} tint={tint} /> : null}

      <HiveMark logo={logo} side={64} x={W - M - 96} y={H - 67} />
      <Text {...text} x={W - M} y={H - 56} fontSize={30} textAnchor="end" fill={theme.textTertiary}>
        Hive
      </Text>
    </Svg>
  );
}

type Numbers = ShareContent['numbers'];

/** Under a map or a list of exercises: all in one line. */
function NumbersRow({ numbers, y }: { numbers: Numbers; y: number }) {
  const column = (W - 2 * M) / numbers.length;
  return numbers.map(({ label, value }, index) => (
    <G key={label} x={M + index * column} y={y}>
      <Text {...text} fontSize={30} fill={theme.textTertiary}>
        {label}
      </Text>
      <Text
        {...text}
        y={64}
        fontSize={numbers.length > 3 ? 46 : 58}
        fontWeight="700"
        fill={theme.text}>
        {value}
      </Text>
    </G>
  ));
}

/** With nothing else to show the numbers are the picture. */
function NumbersBig({ numbers, tint }: { numbers: Numbers; tint: string }) {
  const [first, ...rest] = numbers;
  if (!first) return null;
  return (
    <>
      <Text {...text} x={M} y={490} fontSize={38} fill={theme.textTertiary}>
        {first.label}
      </Text>
      <Text {...text} x={M} y={650} fontSize={170} fontWeight="700" fill={tint}>
        {first.value}
      </Text>
      <NumbersRow numbers={rest} y={800} />
    </>
  );
}

function Zones({ seconds, tint }: { seconds: readonly number[]; tint: string }) {
  const total = sum(seconds) || 1;
  const width = W - 2 * M;
  const shown = seconds.map((value, index) => ({
    value,
    index,
    left: (sum(seconds.slice(0, index)) / total) * width,
  }));
  return (
    <G x={M} y={H - 190}>
      {shown
        .filter(({ value }) => value / total > 0.01)
        .map(({ value, index, left }) => (
          <G key={index} x={left}>
            <Rect
              width={Math.max(4, (value / total) * width - 6)}
              height={26}
              rx={13}
              fill={tint}
              fillOpacity={0.25 + (0.75 * (index + 1)) / seconds.length}
            />
            {value / total > 0.14 ? (
              <Text {...text} y={62} fontSize={24} fill={theme.textTertiary}>
                {`Z${index + 1} ${formatDuration(value)}`}
              </Text>
            ) : null}
          </G>
        ))}
    </G>
  );
}

const text = { fontFamily: Fonts?.sans };
const styles = StyleSheet.create({
  picture: { borderRadius: Layout.radius.list, overflow: 'hidden' },
});
