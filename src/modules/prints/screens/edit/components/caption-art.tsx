import type { Ref } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Text } from 'react-native-svg';

import { captionLayout, inkOf } from '../../../domain/caption';
import type { Page } from '../../../domain/papers';
import type { Caption } from '../../../domain/sheet';

export type CaptionDrawing = Svg;

/** The caption over the sheet. The same drawing is saved, larger, for the printer. */
export function CaptionArt({
  caption,
  page,
  ref,
}: {
  caption: Caption;
  page: Page;
  ref?: Ref<CaptionDrawing>;
}) {
  const { width, height, x, size, lines } = captionLayout(caption, page);
  return (
    <Svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      style={StyleSheet.absoluteFill}
      pointerEvents="none">
      {lines.map(({ text, y }) => (
        <Text
          key={y}
          x={x}
          y={y}
          fontSize={size}
          fontWeight="bold"
          textAnchor="middle"
          fill={inkOf(caption)}>
          {text}
        </Text>
      ))}
    </Svg>
  );
}
