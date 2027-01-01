import { useEffect, useEffectEvent, useState } from 'react';

import { ModuleScreen } from '@/components/ui/module-screen';
import { announce } from '@/lib/announce';
import { doneHaptic, failHaptic, knockHaptic, tapHaptic } from '@/lib/haptics';

import { BombTable } from './components/bomb-table';
import { Result } from './components/result';
import { Setup } from './components/setup';
import { useAwake, useBombClock, useConfirmLeave } from './use-bomb-clock';
import { useKnocks } from './use-knocks';
import { useMaking } from '../../components/use-making';
import { rememberedManual, rememberManual, useMakeBombManual } from '../../data/bomb-queries';
import {
  type BombLevel,
  type Game,
  MISTAKES,
  type Move,
  play,
  startGame,
  tickAt,
} from '../../domain/bomb';
import { manualOf, randomManual } from '../../domain/bomb-manual';
import { booksErrorText, isCanceled } from '../../domain/errors';

/**
 * Bomb squad: one holds the phone with a toy bomb, the others the manual on the Picco, and they talk.
 * The rules are in `domain/bomb.ts`; here are the clock, the hand and what it feels.
 */
export function BooksBomb() {
  const [typed, setTyped] = useState(() => String(rememberedManual() ?? randomManual(Math.random)));
  const [level, setLevel] = useState<BombLevel>('easy');
  const [game, setGame] = useState<Game | null>(null);
  const { mutate, error } = useMakeBombManual();
  const { making, make, cancel } = useMaking(mutate);
  const knocking = useKnocks();
  const [now, setNow] = useBombClock(game, setGame);
  const isPlaying = game?.outcome === 'playing';
  useAwake(isPlaying);
  useConfirmLeave(isPlaying);

  const start = (number: number) => {
    rememberManual(number);
    const at = Date.now();
    setNow(at);
    setGame(startGame(manualOf(number), level, at, Math.random));
  };
  const move = (at: number, touch: Move) => {
    setGame((before) => (before ? play(before, at, touch, Date.now()) : before));
  };

  // What the hand feels: the clock ticking, a mistake, a puzzle solved, the end.
  const beat = isPlaying ? tickAt(game.endsAt - now) : 0;
  const onBeat = useEffectEvent(() => {
    // The knocks are counted in the hand: the clock keeps quiet meanwhile.
    if (isPlaying && !knocking.busy) tapHaptic();
  });
  useEffect(() => onBeat(), [beat]);

  const mistakes = game?.mistakes ?? 0;
  useEffect(() => {
    if (mistakes === 0) return;
    failHaptic();
    announce(`Mistake ${mistakes} of ${MISTAKES}`);
  }, [mistakes]);

  const solved = game?.progress.filter((one) => one.solved).length ?? 0;
  useEffect(() => {
    if (solved === 0) return;
    doneHaptic();
    announce('Solved');
  }, [solved]);

  const outcome = game?.outcome;
  useEffect(() => {
    if (outcome === 'boom') {
      failHaptic();
      knockHaptic();
      announce('The bomb went off');
    }
    if (outcome === 'defused') announce('Defused');
  }, [outcome]);

  return (
    <ModuleScreen
      id="books-bomb"
      title="Bomb squad"
      error={error && !isCanceled(error) ? booksErrorText(error) : null}>
      {game === null ? (
        <Setup
          typed={typed}
          onType={setTyped}
          onAnother={() => setTyped(String(randomManual(Math.random)))}
          level={level}
          onLevel={setLevel}
          making={making}
          onMake={(number) => make({ number })}
          onCancel={cancel}
          onStart={start}
        />
      ) : game.outcome === 'playing' ? (
        <BombTable game={game} now={now} onMove={move} knocking={knocking} />
      ) : (
        <Result
          game={game}
          onAgain={() => start(game.manual.number)}
          onSetup={() => setGame(null)}
        />
      )}
    </ModuleScreen>
  );
}
