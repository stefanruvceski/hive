import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { BombColors, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { BombArt } from './bomb-art';
import { ShapeView } from './shape-view';
import {
  answerOf,
  clockText,
  type Game,
  MISTAKES,
  type Puzzle,
  unsolved,
} from '../../../domain/bomb';
import type { Manual } from '../../../domain/bomb-manual';
import {
  burstCore,
  burstDrawing,
  type Drawing,
  faceDrawing,
  symbolDrawing,
} from '../../../domain/bomb-shapes';

type Props = { game: Game; onAgain: () => void; onSetup: () => void };

const { bomb } = Layout.books;

/** The drawings of an answer with the number each has in the manual: symbols in order, faces with their digits. */
function pictured(manual: Manual, puzzle: Puzzle): { drawing: Drawing; number: number }[] {
  const answer = answerOf(manual, puzzle);
  if (puzzle.kind === 'symbols' && answer.kind === 'symbols') {
    return answer.order.map((key, at) => ({
      drawing: symbolDrawing(puzzle.symbols[key] ?? 0),
      number: answer.numbers[at] ?? 0,
    }));
  }
  if (puzzle.kind === 'face' && answer.kind === 'face') {
    return puzzle.faces.map((face, at) => ({
      drawing: faceDrawing(face),
      number: answer.digits[at] ?? 0,
    }));
  }
  return [];
}

/** After the bomb: a bang with what was left and its right answers, or how much time was to spare. */
export function Result({ game, onAgain, onSetup }: Props) {
  const theme = useTheme();
  const left = unsolved(game);
  return (
    <>
      {game.outcome === 'boom' ? (
        <>
          <View
            style={styles.bang}
            role="img"
            accessible
            aria-label="Bum!"
            testID="books-bomb-boom">
            <ShapeView drawing={burstDrawing} size={bomb.burst} ink={BombColors.burst} />
            <View style={styles.over}>
              <ShapeView drawing={burstCore} size={bomb.burst} ink={BombColors.burstCore} />
            </View>
            <View style={styles.over}>
              <ThemedText numberOfLines={1} adjustsFontSizeToFit style={styles.bum}>
                BUM!
              </ThemedText>
            </View>
          </View>
          <ThemedText type="section" style={styles.centered} testID="books-bomb-why">
            {game.mistakes >= MISTAKES ? 'Three mistakes.' : 'Out of time.'}
          </ThemedText>
          <ThemedText type="hint" style={styles.centered}>
            {`Manual ${game.manual.number}. What was left, and what the manual says about it:`}
          </ThemedText>
          {left.map(({ at, puzzle, name, lines }) => (
            <Card key={at} title={name} testID={`books-bomb-left-${at}`}>
              {lines.map((line) => (
                <ThemedText key={line} type="button">
                  {line}
                </ThemedText>
              ))}
              <View style={styles.answers}>
                {pictured(game.manual, puzzle).map(({ drawing, number }, index) => (
                  // The drawings of an answer stay in their order.
                  <View key={index} style={styles.answer}>
                    <View style={[styles.paper, { backgroundColor: theme.photoPaper }]}>
                      <ShapeView drawing={drawing} size={bomb.answer} paper={theme.photoPaper} />
                    </View>
                    <ThemedText type="button">{number}</ThemedText>
                  </View>
                ))}
              </View>
            </Card>
          ))}
        </>
      ) : (
        <>
          <View style={styles.bang}>
            <BombArt mood="calm" mistakes={0} size={bomb.burst} />
          </View>
          <ThemedText type="section" style={styles.centered} testID="books-bomb-defused">
            {`Defused with ${clockText(game.secondsLeft)} left.`}
          </ThemedText>
          <ThemedText type="hint" style={styles.centered}>
            {game.mistakes === 0
              ? 'Not a single mistake.'
              : `${game.mistakes} of ${MISTAKES} mistakes used.`}
          </ThemedText>
        </>
      )}
      <PrimaryButton label="Again, a new bomb" onPress={onAgain} testID="books-bomb-again" />
      <TextButton
        label="Another manual or level"
        onPress={onSetup}
        align="center"
        testID="books-bomb-setup"
      />
    </>
  );
}

const styles = StyleSheet.create({
  bang: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bum: {
    color: BombColors.ink,
    fontSize: bomb.clock,
    lineHeight: bomb.clock * 1.2,
    fontWeight: '900',
  },
  centered: { textAlign: 'center' },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  answer: { alignItems: 'center', gap: Spacing.one },
  paper: { padding: Spacing.one, borderRadius: Spacing.two },
});
