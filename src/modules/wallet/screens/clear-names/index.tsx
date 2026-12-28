import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';

import { type Named, Round } from './components/round';
import { usePriceBook, usePutNamesBack, useSaveClearNames } from '../../data/price-queries';
import { toName } from '../../domain/clear-names';
import { WalletScreen } from '../components/wallet-screen';

/**
 * Readable names for what the receipts print, and one product for its many spellings: Claude is
 * asked through its app, the answer comes back by paste, and nothing changes before the user has
 * seen it. A hundred products at a time; the next round can join what the earlier ones named.
 */
export function WalletClearNames() {
  const query = usePriceBook();
  const save = useSaveClearNames();
  const putBack = usePutNamesBack();
  const [round, setRound] = useState(0);
  // What the user switched off is not asked about again while the screen is open.
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  const [named, setNamed] = useState<readonly Named[]>([]);
  const book = query.data;
  const waiting = book ? toName(book, leftOut) : [];
  const last = named.at(-1);

  const undo = (one: Named) =>
    putBack.mutate(
      { keys: one.keys, before: one.before },
      {
        onSuccess: () => {
          setNamed((all) => all.filter((other) => other.before !== one.before));
          showSnackbar({ message: 'The old names are back.' });
        },
      },
    );
  const back = last ? (
    <TextButton
      label="Put the last names back"
      disabled={putBack.isPending}
      onPress={() => undo(last)}
      testID="wallet-clear-names-back-to-old"
    />
  ) : null;

  return (
    <WalletScreen
      id="wallet-clear-names"
      title="Clear names"
      scrolls={false}
      error={putBack.isError ? 'The old names were not put back. Try again.' : null}>
      <QueryGate queries={[query]} id="wallet-clear-names">
        {!book ? null : book.products.length === 0 ? (
          <EmptyState
            title="No products yet"
            description="Scan receipts with items, and what they call your products can be made clear here."
            testID="wallet-clear-names-empty"
          />
        ) : waiting.length === 0 ? (
          <EmptyState
            title={leftOut.size > 0 ? 'Nothing more to ask' : 'Every product has a clear name'}
            description={
              leftOut.size > 0
                ? 'What you left out keeps its printed name. Open this screen again to ask about it.'
                : 'When new receipts bring new products, you can name them here.'
            }
            action={back}
            testID="wallet-clear-names-done"
          />
        ) : (
          <Round
            key={round}
            book={book}
            waiting={waiting}
            save={save}
            onSaved={(saved, switchedOff) => {
              setNamed((all) => [...all, saved]);
              setLeftOut((all) => new Set([...all, ...switchedOff]));
              setRound((count) => count + 1);
            }}
            onUndo={undo}
            back={back}
          />
        )}
      </QueryGate>
    </WalletScreen>
  );
}
