import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { BombColors, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { BombArt } from './bomb-art';
import { PuzzlePanel } from './puzzle';
import {
  clockText,
  type Game,
  HURRY,
  MISTAKES,
  moodOf,
  type Move,
  secondsLeft,
} from '../../../domain/bomb';
import { kindNames } from '../../../domain/bomb-manual';
import type { Knocking } from '../use-knocks';

type Props = {
  game: Game;
  now: number;
  onMove: (at: number, move: Move) => void;
  knocking: Knocking;
};

const { bomb } = Layout.books;

/** A bomb that ticks: the clock and the mistakes always in sight, one puzzle at a time under them. */
export function BombTable({ game, now, onMove, knocking }: Props) {
  const theme = useTheme();
  const [at, setAt] = useState(0);
  const puzzle = game.puzzles[at];
  const progress = game.progress[at];
  const seconds = secondsLeft(game, now);
  const next = game.progress.findIndex((one, index) => !one.solved && index !== at);
  if (!puzzle || !progress) return null;
  return (
    <>
      <View style={styles.top}>
        <BombArt mood={moodOf(game, now)} mistakes={game.mistakes} />
        <View style={styles.numbers}>
          <ThemedText
            role="timer"
            aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds left`}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.clock, { color: seconds <= HURRY ? theme.danger : theme.text }]}
            testID="books-bomb-clock">
            {clockText(seconds)}
          </ThemedText>
          <View
            style={styles.marks}
            accessible
            aria-label={`${game.mistakes} of ${MISTAKES} mistakes`}
            testID="books-bomb-mistakes">
            {Array.from({ length: MISTAKES }, (_, mistake) => (
              <View
                // A mark is known by its place.
                key={mistake}
                style={[
                  styles.mark,
                  { borderColor: theme.danger },
                  mistake < game.mistakes && { backgroundColor: theme.danger },
                ]}
              />
            ))}
          </View>
          <ThemedText type="hint">{`Manual ${game.manual.number}`}</ThemedText>
        </View>
      </View>
      <View style={styles.tabs} role="tablist">
        {game.puzzles.map(({ kind }, index) => {
          const solved = game.progress[index]?.solved === true;
          const selected = index === at;
          return (
            <Pressable
              // A puzzle is known by its place on the bomb.
              key={index}
              role="tab"
              aria-selected={selected}
              aria-label={`Puzzle ${index + 1}, ${kindNames[kind]}${solved ? ', solved' : ''}`}
              onPress={() => setAt(index)}
              testID={`books-bomb-tab-${index}`}
              style={[
                styles.tab,
                { borderColor: selected ? theme.accent : theme.controlBorder },
                solved && { backgroundColor: theme.accentFill },
              ]}>
              <ThemedText type="button" themeColor={solved ? 'accentText' : 'text'}>
                {solved ? '✓' : String(index + 1)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      <ThemedText
        role="heading"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.name}
        testID="books-bomb-name">
        {kindNames[puzzle.kind]}
      </ThemedText>
      {progress.solved ? (
        <View style={styles.solved} testID="books-bomb-solved">
          <ThemedText type="button" style={styles.solvedText}>
            REŠENO
          </ThemedText>
          {next >= 0 ? (
            <PrimaryButton
              label="Next puzzle"
              onPress={() => setAt(next)}
              testID="books-bomb-next"
            />
          ) : null}
        </View>
      ) : (
        <PuzzlePanel
          puzzle={puzzle}
          progress={progress}
          onMove={(move) => onMove(at, move)}
          knocking={knocking}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  numbers: { flex: 1, gap: Spacing.one },
  clock: {
    fontSize: bomb.clock,
    lineHeight: bomb.clock * 1.15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  marks: { flexDirection: 'row', gap: Spacing.two },
  mark: {
    width: bomb.mark,
    height: bomb.mark,
    borderRadius: bomb.mark / 2,
    borderWidth: bomb.border,
  },
  tabs: { flexDirection: 'row', gap: Spacing.two },
  tab: {
    flex: 1,
    minHeight: bomb.tab,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: bomb.radius,
    borderWidth: bomb.border,
  },
  name: {
    fontSize: bomb.name,
    lineHeight: bomb.name * 1.3,
    fontWeight: '800',
    textAlign: 'center',
  },
  solved: {
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: bomb.radius,
    backgroundColor: BombColors.panel,
  },
  solvedText: {
    color: BombColors.ink,
    fontSize: bomb.name,
    lineHeight: bomb.name * 1.3,
    textAlign: 'center',
  },
});
