import { useState } from 'react';

import { doneHaptic, failHaptic, tapHaptic } from '@/lib/haptics';
import { goBack } from '@/utils/navigation';

import { Board } from './components/board';
import { Start } from './components/start';
import { TheEnd } from './components/the-end';
import { type Cell, endTurn, type Game, openCard, startGame } from '../../domain/key';

/** A game as it stands. Only in memory: a game that is left is gone, the photos stay in the pool. */
type Play = { photos: string[]; game: Game; last: Cell | null };

/**
 * Ključ ("The Key"): a word game for two teams on the owner's own photos. The phone lies on the table
 * with the photos; the reader, in the captains' hands, shows whose they are.
 */
export function BooksKey() {
  const [play, setPlay] = useState<Play | null>(null);
  if (!play) {
    return (
      <Start onPlay={(key, photos) => setPlay({ photos, game: startGame(key), last: null })} />
    );
  }
  const { photos, game } = play;
  if (game.ending) {
    return (
      <TheEnd
        photos={photos}
        game={game}
        ending={game.ending}
        // The start screen comes back empty: new photos by lot, and a new number to type.
        onAgain={() => setPlay(null)}
        onDone={goBack}
      />
    );
  }
  const open = (index: number) => {
    const cell = game.key.cells[index];
    const after = openCard(game, index);
    // Two hands at once: the second finds the photo open and nothing happens.
    if (after === game || cell === undefined) return;
    if (cell === 'x') failHaptic();
    else if (after.ending) doneHaptic();
    else tapHaptic();
    setPlay({ photos, game: after, last: cell });
  };
  return (
    <Board
      photos={photos}
      game={game}
      last={play.last}
      onOpen={open}
      onEndTurn={() => setPlay({ ...play, game: endTurn(game) })}
      onLeave={() => setPlay(null)}
    />
  );
}
