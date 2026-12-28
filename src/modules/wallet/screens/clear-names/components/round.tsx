import { type ReactElement, useState } from 'react';

import { PasteAnswer } from '@/components/paste-answer';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { FormError } from '@/components/ui/form-error';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionLabel } from '@/components/ui/section-label';
import { shareText } from '@/components/ui/share-text';
import { useAcceptAnswer } from '@/components/use-accept-answer';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { countLabel } from '@/utils/plural';

import { NameRow } from './name-row';
import type { PriceBook, useSaveClearNames } from '../../../data/price-queries';
import type { AliasGroup } from '../../../domain/aliases';
import {
  ASKED_AT_ONCE,
  type ClearName,
  clearNamesMessage,
  readClearNames,
} from '../../../domain/clear-names';
import type { Product } from '../../../domain/price-book';
import { WalletList } from '../../components/wallet-screen';

const ID = 'wallet-clear-names';

type Row = { id: string; title: string } | { id: string; name: ClearName };

/** The rows under their headings: what to look at first, then the joined ones, then the rest. */
function rowsOf(names: readonly ClearName[]): Row[] {
  const parts = [
    { id: 'check', title: 'Check these', names: names.filter((name) => name.check) },
    {
      id: 'joined',
      title: 'Joined',
      names: names.filter((name) => !name.check && name.keys.length > 1),
    },
    { id: 'new', title: 'New names', names: names.filter((n) => !n.check && n.keys.length === 1) },
  ];
  return parts.flatMap(({ id, title, names: mine }) =>
    mine.length === 0
      ? []
      : [{ id: `label/${id}`, title }, ...mine.map((name) => ({ id: name.key, name }))],
  );
}

/** What was named in one round, and how it was before: enough to put it back. */
export type Named = { keys: readonly string[]; before: readonly AliasGroup[] };

type Props = {
  book: PriceBook;
  /** Every product without a clear name; one question is about the first hundred. */
  waiting: readonly Product[];
  /** The screen's own mutation: this round may be over before it has settled. */
  save: Pick<ReturnType<typeof useSaveClearNames>, 'mutate' | 'isPending'>;
  /** `leftOut` are the keys of the names the user switched off. */
  onSaved: (named: Named, leftOut: readonly string[]) => void;
  onUndo: (named: Named) => void;
  /** The way back from an earlier round. */
  back: ReactElement | null;
};

/** One question to Claude, its answer, and what the user takes from it. */
export function Round({ book, waiting, save, onSaved, onUndo, back }: Props) {
  const accept = useAcceptAnswer();
  const [answer, setAnswer] = useState('');
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  useConfirmDiscard(answer.trim());
  // While it is being saved the products already have the names, so the answer has nothing new.
  const read = save.isPending || answer.trim() === '' ? null : readClearNames(answer, book);
  const names = read?.ok ? read.names : [];
  // What has to be looked at starts switched off.
  const isOn = (name: ClearName) => (name.check === null) !== turned.has(name.key);
  const taken = names.filter(isOn);
  const asked = waiting.slice(0, ASKED_AT_ONCE);
  const answered = new Set(names.flatMap((name) => name.keys));
  const missing = asked.filter((product) => !answered.has(product.key)).length;

  const use = () => {
    const keys = taken.flatMap((name) => name.keys);
    const leftOut = names.filter((name) => !isOn(name)).flatMap((name) => name.keys);
    accept<AliasGroup[]>({
      save: (callbacks) => save.mutate(taken, callbacks),
      undo: (before) => onUndo({ keys, before }),
      onSaved: (before) => onSaved({ keys, before }, leftOut),
      done: `${countLabel(taken.length, 'product')} named.`,
      failed: 'The names were not saved.',
    });
  };

  const toggle = (key: string) =>
    setTurned((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <WalletList
      id={ID}
      data={rowsOf(names)}
      keyExtractor={(row) => row.id}
      header={
        <>
          <Card
            title={`${countLabel(waiting.length, 'product')} to name`}
            about={
              'They are called what the receipt prints. ' +
              (waiting.length > asked.length
                ? `Each question is about the ${ASKED_AT_ONCE} you buy most. `
                : '') +
              'Claude gets the names, how things are sold and in which shops, never prices, dates or amounts.'
            }
            testID={`${ID}-ask`}>
            <PrimaryButton
              label="Send to Claude"
              onPress={() => shareText(clearNamesMessage(book, waiting))}
              testID={`${ID}-send`}
            />
          </Card>
          <PasteAnswer
            id={ID}
            value={answer}
            onChange={(text) => {
              setAnswer(text);
              setTurned(new Set());
            }}
          />
          {read && !read.ok ? <FormError message={read.message} testID={`${ID}-unread`} /> : null}
          {read?.ok ? (
            <>
              <ThemedText type="hint" testID={`${ID}-notes`}>
                {[
                  'Tap a name you don’t want.',
                  missing > 0 &&
                    `${countLabel(missing, 'product')} not in the answer; the next question asks again.`,
                  read.unknown.length > 0 && `Not in Hive, left out: ${read.unknown.join(', ')}.`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </ThemedText>
              <PrimaryButton
                label={`Use ${countLabel(taken.length, 'name')}`}
                disabled={taken.length === 0}
                onPress={use}
                testID={`${ID}-use`}
              />
            </>
          ) : null}
          {back}
        </>
      }
      renderItem={(row) =>
        'name' in row ? (
          <NameRow name={row.name} on={isOn(row.name)} onPress={() => toggle(row.name.key)} />
        ) : (
          <SectionLabel testID={`${ID}-${row.id.replace('/', '-')}`}>{row.title}</SectionLabel>
        )
      }
    />
  );
}
