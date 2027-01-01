import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { cellLook } from './cell-look';
import { useMaking } from '../../../components/use-making';
import {
  POOL_MOST,
  useAddKeyPhotos,
  useClearKeyPool,
  useKeyPool,
  useMakeKey,
} from '../../../data/key-queries';
import { booksErrorText, isCanceled } from '../../../domain/errors';
import {
  CARDS,
  dealPhotos,
  DUO_CLUES,
  type Key,
  KEY_COUNTS,
  keyOf,
  KEYS,
  LAST_KEY,
  readKeyNumber,
} from '../../../domain/key';

type Props = { onPlay: (key: Key, photos: string[]) => void };

const photosOf = (count: number) => (count === 1 ? '1 photo' : `${count} photos`);

/** What the number typed stands for, so a wrong page is noticed before the game. */
function aboutKey({ number, mode, starts }: Key): string {
  if (mode === 'duo') {
    return `Key ${number}: everyone together. Find ${KEY_COUNTS.duo.first} photos in ${DUO_CLUES} clues.`;
  }
  const team = starts === 'black' ? 'Crni (black)' : 'Beli (white)';
  return `Key ${number}: two teams. ${team} start, as the page says.`;
}

/** Before a game: the photos it is played with, the book for the reader, and the number of its page. */
export function Start({ onPlay }: Props) {
  const pool = useKeyPool();
  const add = useAddKeyPhotos();
  const clear = useClearKeyPool();
  const { mutate, error } = useMakeKey();
  const { making, make, cancel } = useMaking(mutate);
  const [typed, setTyped] = useState('');

  const photos = pool.data ?? [];
  const room = POOL_MOST - photos.length;
  const number = readKeyNumber(typed);
  const key = number === null ? null : keyOf(number);
  const missing =
    photos.length < CARDS
      ? `Add ${photosOf(CARDS - photos.length)} more: a game needs ${CARDS}.`
      : key
        ? null
        : `Type the number of the key the captains opened, 1 to ${LAST_KEY}.`;

  const addPhotos = () =>
    add.mutate(room, {
      onSuccess: (result) => {
        if (!result) return;
        const added = `${photosOf(result.added)} added.`;
        showSnackbar(
          result.leftOut > 0
            ? {
                message: `${added} ${photosOf(result.leftOut)} could not be opened.`,
                tone: 'error',
              }
            : { message: added },
        );
      },
    });
  const removeAll = () =>
    Alert.alert('Remove all photos?', 'Only Hive’s small copies go. Your gallery stays as it is.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove all', style: 'destructive', onPress: () => clear.mutate() },
    ]);

  const problem = (error && !isCanceled(error) ? error : null) ?? add.error ?? clear.error;
  return (
    <ModuleScreen id="books-key" title="The Key" error={problem ? booksErrorText(problem) : null}>
      <ThemedText>
        Ključ, a word game on your own photos. The phone lies on the table with 20 of them. The two
        captains share the Picco: its page shows whose photos are whose. A captain says one word and
        one number, and the team opens the photos it fits.
      </ThemedText>
      <QueryGate queries={[pool]} id="books-key-pool">
        <Card title="Photos" value={photosOf(photos.length)} testID="books-key-photos">
          <ThemedText type="hint">
            {`Hive keeps small copies on this phone, and nowhere else. Every game draws ${CARDS} by lot.`}
          </ThemedText>
          {add.isPending ? (
            <LoadingState testID="books-key-adding" />
          ) : (
            <View style={styles.actions}>
              <TextButton
                label="Add photos"
                onPress={addPhotos}
                disabled={room <= 0}
                align="start"
                testID="books-key-add"
              />
              <TextButton
                label="Remove all"
                onPress={removeAll}
                disabled={photos.length === 0 || clear.isPending}
                destructive
                testID="books-key-clear"
              />
            </View>
          )}
        </Card>
        <Card title="The book" testID="books-key-book">
          <ThemedText type="hint">
            {`Make it once. It has ${KEYS.teams} keys for two teams of ${cellLook.black.word} (black) and ${cellLook.white.word} (white), ${KEYS.duo} for two or three players, and the rules in Serbian.`}
          </ThemedText>
          {making === null ? (
            <TextButton
              label="Put the book on the Picco"
              onPress={() => make({})}
              align="start"
              testID="books-key-make"
            />
          ) : (
            <View style={styles.wait}>
              <LoadingState testID="books-key-making" />
              <ThemedText type="footnote">{`Making the book… ${Math.round(making * 100)} %`}</ThemedText>
              <TextButton label="Cancel" onPress={cancel} testID="books-key-cancel" />
            </View>
          )}
        </Card>
        <Card title="A game" testID="books-key-game">
          <Field
            label="Number of the key"
            placeholder={`1 to ${LAST_KEY}`}
            value={typed}
            onChangeText={setTyped}
            keyboardType="number-pad"
            maxLength={3}
            testID="books-key-number"
          />
          <ThemedText type="hint" aria-live="polite" testID="books-key-about">
            {key
              ? aboutKey(key)
              : 'The captains open any key in the book and tell you its number, nothing else.'}
          </ThemedText>
        </Card>
        {missing ? (
          <ThemedText type="footnote" style={styles.centered} testID="books-key-missing">
            {missing}
          </ThemedText>
        ) : null}
        <PrimaryButton
          label="Play"
          disabled={missing !== null}
          onPress={() => key && onPlay(key, dealPhotos(photos, Math.random))}
          testID="books-key-play"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  wait: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  centered: { textAlign: 'center' },
});
