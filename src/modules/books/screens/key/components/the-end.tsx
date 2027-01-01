import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Wallpaper } from '@/components/ui/wallpaper';
import { MaxContentWidth, Spacing } from '@/constants/theme';

import { cellLook } from './cell-look';
import { KeyGrid } from './key-grid';
import { type Ending, type Game, leftOf } from '../../../domain/key';

type Props = {
  photos: readonly string[];
  game: Game;
  ending: Ending;
  onAgain: () => void;
  onDone: () => void;
};

/** Who won, and why. */
function verdict(game: Game, { winner, why }: Ending): { title: string; why: string } {
  if (game.key.mode === 'duo') {
    if (winner) return { title: 'You won', why: 'You found all nine photos.' };
    const left = leftOf(game, 'black');
    return {
      title: 'You lost',
      why:
        why === 'x'
          ? 'You opened an X.'
          : `The clues ran out with ${left === 1 ? 'one photo' : `${left} photos`} left.`,
    };
  }
  const team = winner ? cellLook[winner].word : '';
  const other = cellLook[winner === 'black' ? 'white' : 'black'].word;
  return {
    title: `${team} win`,
    why: why === 'x' ? `${other} opened the X.` : `All photos of ${team} are open.`,
  };
}

/** The end of a game: the result, and the whole key over the photos. */
export function TheEnd({ photos, game, ending, onAgain, onDone }: Props) {
  const { title, why } = verdict(game, ending);
  return (
    <Wallpaper style={styles.fill} testID="books-key-end">
      <SafeAreaView style={[styles.fill, styles.screen]}>
        <View style={styles.result}>
          <ThemedText type="title" role="heading" aria-live="polite" testID="books-key-winner">
            {title}
          </ThemedText>
          <ThemedText type="hint" style={styles.centered} testID="books-key-why">
            {`${why} Key ${game.key.number}.`}
          </ThemedText>
        </View>
        <KeyGrid photos={photos} cells={game.key.cells} open={game.key.cells.map(() => true)} />
        <PrimaryButton label="Again" onPress={onAgain} testID="books-key-again" />
        <TextButton label="Done" onPress={onDone} testID="books-key-done" />
      </SafeAreaView>
    </Wallpaper>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.two,
    gap: Spacing.two,
  },
  result: { alignItems: 'center', gap: Spacing.one },
  centered: { textAlign: 'center' },
});
