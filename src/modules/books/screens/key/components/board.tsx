import { Image } from 'expo-image';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { cellLook } from './cell-look';
import { KeyGrid, photoName } from './key-grid';
import { canEndTurn, type Cell, type Game, leftOf, type Team } from '../../../domain/key';

type Props = {
  photos: readonly string[];
  game: Game;
  /** What the last photo turned out to be; null before the first one. */
  last: Cell | null;
  onOpen: (index: number) => void;
  onEndTurn: () => void;
  onLeave: () => void;
};

const AWAKE = 'books-key';
/**
 * A second tap that lands where "Open" appears is the same tap twice, not a decision: a hand that is not
 * steady taps twice within this long.
 */
const SECOND_TAP_MS = 500;

/** What happened and what comes now, for everyone around the table. */
function news({ key, turn, opened, cluesLeft }: Game, last: Cell | null): string {
  const team = cellLook[turn].word;
  const word = 'Captain: one word and one number.';
  if (key.mode === 'duo') {
    if (last === null) return word;
    if (opened > 0) return 'Right. Go on, or end the turn.';
    const left = cluesLeft === 1 ? 'One clue is left.' : `${cluesLeft} clues are left.`;
    return `${last === 'neutral' ? 'Nobody’s photo.' : 'That word is spent.'} ${left}`;
  }
  if (last === null) return `${team} start. ${word}`;
  if (opened > 0) return `Right. ${team} go on, or end the turn.`;
  // A photo of the team that is on now was opened for them.
  const whose =
    last === 'neutral' ? 'Nobody’s photo. ' : last === turn ? `A photo of ${team}. ` : '';
  return `${whose}${team} play now. ${word}`;
}

/** The phone on the table: 20 photos, whose turn it is, and how many each team still has to find. */
export function Board({ photos, game, last, onOpen, onEndTurn, onLeave }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<{ index: number; since: number } | null>(null);
  const isDuo = game.key.mode === 'duo';

  // People look at the photos for minutes without touching the phone.
  useEffect(() => {
    activateKeepAwakeAsync(AWAKE).catch(() => undefined);
    return () => {
      deactivateKeepAwake(AWAKE).catch(() => undefined);
    };
  }, []);

  const ask = () =>
    Alert.alert('Leave this game?', 'It is not kept. The photos stay in the pool.', [
      { text: 'Keep playing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onLeave },
    ]);
  // Back, a swipe or the hardware button: first out of the large photo, then out of the game, and only
  // after a question. The game ends on the start screen, so the navigation itself is never let through.
  usePreventRemove(true, () => (shown ? setShown(null) : ask()));

  const open = () => {
    if (!shown || Date.now() - shown.since < SECOND_TAP_MS) return;
    setShown(null);
    onOpen(shown.index);
  };

  const shownCell = shown && game.open[shown.index] ? (game.key.cells[shown.index] ?? null) : null;
  return (
    <Wallpaper style={styles.fill} testID="books-key-board">
      {/* Under the large photo the board is not there for a screen reader either. */}
      <SafeAreaView aria-hidden={shown !== null} style={[styles.fill, styles.screen]}>
        <View style={styles.top}>
          <TextButton label="Leave" onPress={ask} align="start" testID="books-key-leave" />
          <View style={styles.counts}>
            <Count
              team="black"
              word={isDuo ? 'To find' : cellLook.black.word}
              left={leftOf(game, 'black')}
              onTurn={!isDuo && game.turn === 'black'}
            />
            {isDuo ? (
              <ThemedText type="pill" testID="books-key-clues">
                {`Clues left ${game.cluesLeft}`}
              </ThemedText>
            ) : (
              <Count
                team="white"
                word={cellLook.white.word}
                left={leftOf(game, 'white')}
                onTurn={game.turn === 'white'}
              />
            )}
          </View>
          <TextButton
            label="End turn"
            onPress={onEndTurn}
            disabled={!canEndTurn(game)}
            testID="books-key-end-turn"
          />
        </View>
        <ThemedText type="footnote" aria-live="polite" style={styles.news} testID="books-key-news">
          {news(game, last)}
        </ThemedText>
        <KeyGrid
          photos={photos}
          cells={game.key.cells}
          open={game.open}
          onPress={(index) => setShown({ index, since: Date.now() })}
        />
      </SafeAreaView>
      {shown ? (
        <View
          accessibilityViewIsModal
          style={[
            StyleSheet.absoluteFill,
            styles.large,
            {
              backgroundColor: theme.background,
              paddingTop: insets.top + Layout.screenMargin,
              paddingBottom: insets.bottom + Layout.screenMargin,
            },
          ]}
          testID="books-key-large">
          <Image
            source={{ uri: photos[shown.index] }}
            contentFit="contain"
            accessibilityLabel={photoName(shown.index, shownCell)}
            style={styles.picture}
            testID="books-key-large-photo"
          />
          {shownCell ? (
            <ThemedText type="section" style={styles.news} testID="books-key-large-whose">
              {cellLook[shownCell].word}
            </ThemedText>
          ) : (
            <PrimaryButton
              label={isDuo ? 'Open this photo' : `Open for ${cellLook[game.turn].word}`}
              onPress={open}
              testID="books-key-open"
            />
          )}
          <TextButton
            label="Back to the photos"
            onPress={() => setShown(null)}
            testID="books-key-close"
          />
        </View>
      ) : null}
    </Wallpaper>
  );
}

/** How many photos a team still has to find; the team on turn has a ring and is said to be on turn. */
function Count({
  team,
  word,
  left,
  onTurn,
}: {
  team: Team;
  word: string;
  left: number;
  onTurn: boolean;
}) {
  const theme = useTheme();
  const { color, ink } = cellLook[team];
  return (
    <View
      accessible
      aria-label={`${word}: ${left} left${onTurn ? ', their turn' : ''}`}
      aria-selected={onTurn}
      style={[
        styles.count,
        { backgroundColor: theme[color], borderColor: onTurn ? theme.accentStrong : theme.divider },
      ]}
      testID={`books-key-count-${team}`}>
      <ThemedText type="pill" themeColor={ink}>
        {`${onTurn ? '▶ ' : ''}${word} ${left}`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.two,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
  },
  // At a large text size the three wrap under each other.
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counts: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  count: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Layout.books.key.radius,
    borderWidth: Layout.books.key.ring,
  },
  news: { textAlign: 'center' },
  large: {
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.three,
  },
  picture: { flex: 1 },
});
