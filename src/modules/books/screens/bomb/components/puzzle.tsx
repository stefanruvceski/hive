import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';
import { BombColors, Layout, Spacing } from '@/constants/theme';

import { Key } from './key';
import { ShapeView } from './shape-view';
import type { Move, Progress, Puzzle } from '../../../domain/bomb';
import { colorWords, knockWords, soundWords } from '../../../domain/bomb-manual';
import {
  arrowDrawing,
  faceDrawing,
  faceName,
  lampDrawing,
  symbolDrawing,
  symbolName,
} from '../../../domain/bomb-shapes';
import type { Knocking } from '../use-knocks';

type Props = {
  puzzle: Puzzle;
  progress: Progress;
  onMove: (move: Move) => void;
  knocking: Knocking;
};

const { bomb } = Layout.books;
const pairs = <T,>(list: readonly T[]): T[][] => [list.slice(0, 2), list.slice(2, 4)];

/** One puzzle of the bomb, as large as a thumb in a hurry needs. Its words are Serbian: they are said aloud. */
export function PuzzlePanel({ puzzle, progress, onMove, knocking }: Props) {
  if (puzzle.kind === 'wires') {
    return (
      <View style={styles.panel}>
        {puzzle.colors.map((color, wire) => {
          const cut = progress.spent.includes(wire);
          const name = colorWords[color].is.toLowerCase();
          const ends = [styles.wire, { backgroundColor: BombColors.wires[color] }];
          return (
            <Pressable
              // A wire is known by its place.
              key={wire}
              role="button"
              aria-label={`Žica ${wire + 1}, ${name}${cut ? ', presečena' : ''}`}
              aria-disabled={cut}
              disabled={cut}
              onPress={() => onMove({ kind: 'cut', wire })}
              testID={`books-bomb-wire-${wire}`}
              style={styles.wireRow}>
              <ThemedText type="button" style={styles.wireNumber}>
                {wire + 1}
              </ThemedText>
              <View style={ends} />
              {cut ? <View style={styles.cut} testID={`books-bomb-wire-${wire}-cut`} /> : null}
              {cut ? <View style={ends} /> : null}
            </Pressable>
          );
        })}
      </View>
    );
  }
  if (puzzle.kind === 'symbols') {
    return (
      <View style={styles.panel}>
        {pairs(puzzle.symbols.map((symbol, key) => ({ symbol, key }))).map((row) => (
          <View key={row[0]?.key} style={styles.keys}>
            {row.map(({ symbol, key }) => (
              <Key
                key={key}
                label={`Znak: ${symbolName(symbol)}`}
                spent={progress.spent.includes(key)}
                onPress={() => onMove({ kind: 'press', key })}
                testID={`books-bomb-symbol-${key}`}>
                <ShapeView drawing={symbolDrawing(symbol)} size={bomb.symbol} />
              </Key>
            ))}
          </View>
        ))}
      </View>
    );
  }
  if (puzzle.kind === 'knocks') {
    return <Knocks knocks={puzzle.knocks} onMove={onMove} knocking={knocking} />;
  }
  if (puzzle.kind === 'face') {
    const face = puzzle.faces[Math.min(progress.step, puzzle.faces.length - 1)] ?? 0;
    return (
      <View style={styles.panel}>
        <ThemedText type="button" style={styles.ink} testID="books-bomb-face-count">
          {`LICE ${Math.min(progress.step + 1, puzzle.faces.length)} OD ${puzzle.faces.length}`}
        </ThemedText>
        <View style={styles.keys}>
          <Key
            label={`Lice: ${faceName(face)}`}
            onPress={() => onMove({ kind: 'touch' })}
            testID="books-bomb-face">
            <ShapeView drawing={faceDrawing(face)} size={bomb.face} />
          </Key>
        </View>
      </View>
    );
  }
  if (puzzle.kind === 'words') {
    const round = puzzle.rounds[Math.min(progress.step, puzzle.rounds.length - 1)];
    return (
      <View style={styles.panel}>
        <View
          style={styles.display}
          accessible
          aria-label={`Piše: ${soundWords[round?.shown ?? 0]}`}>
          <ThemedText type="code" style={styles.shown} testID="books-bomb-word-shown">
            {soundWords[round?.shown ?? 0]}
          </ThemedText>
        </View>
        {pairs((round?.keys ?? []).map((word, key) => ({ word, key }))).map((row) => (
          <View key={row[0]?.key} style={styles.keys}>
            {row.map(({ word, key }) => (
              <Key
                key={key}
                label={soundWords[word] ?? ''}
                text={soundWords[word]}
                onPress={() => onMove({ kind: 'press', key })}
                testID={`books-bomb-word-${key}`}
              />
            ))}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.panel}>
      <View
        style={styles.lamps}
        accessible
        aria-label={`Lampe: ${puzzle.lamps.map((lit, lamp) => `${lamp + 1} ${lit ? 'svetli' : 'ne svetli'}`).join(', ')}`}
        testID="books-bomb-lamps">
        {puzzle.lamps.map((lit, lamp) => (
          // A lamp is known by its place.
          <View key={lamp} style={styles.lamp}>
            <ShapeView
              drawing={lampDrawing(lit)}
              size={bomb.lamp}
              ink={lit ? BombColors.lampOn : BombColors.lampOff}
              paper={lit ? BombColors.key : BombColors.lampOff}
              testID={`books-bomb-lamp-${lamp}-${lit ? 'on' : 'off'}`}
            />
            <ThemedText type="button" style={styles.lampNumber}>
              {lamp + 1}
            </ThemedText>
          </View>
        ))}
      </View>
      <View style={styles.keys}>
        {progress.switches.map((up, at) => (
          <Key
            // A switch is known by its place.
            key={at}
            role="switch"
            aria-checked={up}
            label={`Prekidač ${at + 1}, ${up ? 'gore' : 'dole'}`}
            onPress={() => onMove({ kind: 'flip', at })}
            testID={`books-bomb-switch-${at}`}>
            <ShapeView drawing={arrowDrawing(up)} size={bomb.switch.arrow} />
            <ThemedText type="button" style={styles.ink}>
              {at + 1}
            </ThemedText>
          </Key>
        ))}
      </View>
      <View style={styles.keys}>
        <Key
          label="Gotovo"
          text="GOTOVO"
          onPress={() => onMove({ kind: 'confirm' })}
          testID="books-bomb-confirm"
        />
      </View>
    </View>
  );
}

type KnocksProps = Pick<Props, 'onMove' | 'knocking'> & { knocks: readonly [number, number] };

/** The bomb knocks in the hand; for a phone that can not, a light blinks the same way. */
function Knocks({ knocks, onMove, knocking }: KnocksProps) {
  const [shown, setShown] = useState(false);
  const lit = shown && knocking.lit;
  return (
    <View style={styles.panel}>
      <Pressable
        role="button"
        aria-label="Oseti kucanje"
        aria-disabled={knocking.busy}
        onPress={() => knocking.play(knocks)}
        testID="books-bomb-feel"
        style={[styles.heart, { backgroundColor: lit ? BombColors.lampOn : BombColors.key }]}>
        <ThemedText type="button" style={styles.ink}>
          {knocking.busy ? 'KUCA…' : 'OSETI'}
        </ThemedText>
      </Pressable>
      <TextButton
        label={shown ? 'Kuca i svetlom' : 'Ne osećam: pokaži svetlom'}
        onPress={() => setShown(!shown)}
        align="center"
        testID="books-bomb-show-knocks"
      />
      {pairs(knockWords.map((word, key) => ({ word, key }))).map((row) => (
        <View key={row[0]?.key} style={styles.keys}>
          {row.map(({ word, key }) => (
            <Key
              key={key}
              label={word}
              text={word}
              onPress={() => onMove({ kind: 'press', key })}
              testID={`books-bomb-knock-${key}`}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: bomb.radius,
    backgroundColor: BombColors.panel,
    alignItems: 'stretch',
  },
  keys: { flexDirection: 'row', gap: Spacing.two },
  ink: { color: BombColors.ink, textAlign: 'center' },
  wireRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: bomb.wire.row,
    gap: Spacing.two,
  },
  wireNumber: { color: BombColors.ink, minWidth: bomb.mark, textAlign: 'center' },
  wire: {
    flex: 1,
    height: bomb.wire.height,
    borderRadius: bomb.wire.height / 2,
    borderWidth: bomb.border,
    borderColor: BombColors.ink,
  },
  cut: { width: bomb.wire.gap },
  display: {
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: bomb.radius,
    backgroundColor: BombColors.display,
  },
  shown: {
    color: BombColors.displayText,
    fontSize: bomb.display,
    lineHeight: bomb.display * 1.3,
  },
  lamps: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    padding: Spacing.two,
    borderRadius: bomb.radius,
    backgroundColor: BombColors.ink,
  },
  lamp: { alignItems: 'center' },
  lampNumber: { color: BombColors.key },
  heart: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    width: bomb.heart,
    height: bomb.heart,
    borderRadius: bomb.heart / 2,
    borderWidth: bomb.border,
    borderColor: BombColors.ink,
  },
});
