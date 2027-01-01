import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Chips } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { NewCase } from './components/new-case';
import { People } from './components/people';
import { type Player, useMakeMystery } from '../../data/mystery-queries';
import { forgetPhoto } from '../../data/photo';
import { booksErrorText, isCanceled } from '../../domain/errors';
import { type MysteryCase, PLAYERS } from '../../domain/mystery';
import { type MysteryCaseId, mysteryCaseIds, mysteryCases } from '../../domain/mystery-cases';

type Choice = MysteryCaseId | 'new';

/** A party game: the people at the table are the suspects in a book that goes round from hand to hand. */
export function BooksMystery() {
  const [players, setPlayers] = useState<readonly Player[]>([]);
  const [choice, setChoice] = useState<Choice>('mile');
  const [written, setWritten] = useState<MysteryCase | null>(null);
  const mystery = choice === 'new' ? written : mysteryCases[choice];
  const { making, error, make, cancel } = useMaking();
  const photos = useRef<string[]>([]);
  // The photos of friends go with the screen; the book has its own.
  useEffect(() => () => photos.current.forEach(forgetPhoto), []);
  const add = (player: Player) => {
    photos.current.push(player.photo);
    setPlayers((before) => [...before, player]);
  };
  const missing = whatIsMissing(players, mystery);
  return (
    <ModuleScreen
      id="books-mystery"
      title="Murder mystery"
      error={error && !isCanceled(error) ? booksErrorText(error) : null}>
      <ThemedText>
        Everyone at the table is a suspect. The Picco goes round, each reads only their own secret,
        and then you find out who did it. Hive draws the murderer by lot, so you can play too.
      </ThemedText>
      <People players={players} onAdd={add} onChange={setPlayers} />
      <Card title="The case" testID="books-mystery-case-card">
        <Chips
          options={[
            ...mysteryCaseIds.map((id) => ({ value: id, label: mysteryCases[id].title })),
            { value: 'new' as const, label: 'A new one' },
          ]}
          value={choice}
          onChange={setChoice}
          idPrefix="books-mystery-case"
          label="The case"
          maxRows={mysteryCaseIds.length + 1}
        />
        {choice === 'new' ? null : (
          <ThemedText type="hint">{mysteryCases[choice].teaser}</ThemedText>
        )}
      </Card>
      {choice === 'new' ? <NewCase written={written} onWritten={setWritten} /> : null}
      {making === null ? (
        <>
          {missing ? (
            <ThemedText type="footnote" testID="books-mystery-missing" style={styles.centered}>
              {missing}
            </ThemedText>
          ) : null}
          <PrimaryButton
            label="Put it on the Picco"
            disabled={missing !== null}
            onPress={() => mystery && make(mystery, players)}
            testID="books-mystery-make"
          />
        </>
      ) : (
        <View style={styles.wait}>
          <LoadingState testID="books-mystery-making" />
          <ThemedText type="footnote">{`Making the book… ${Math.round(making * 100)} %`}</ThemedText>
          <TextButton label="Cancel" onPress={cancel} testID="books-mystery-cancel" />
        </View>
      )}
    </ModuleScreen>
  );
}

function whatIsMissing(players: readonly Player[], mystery: MysteryCase | null): string | null {
  const names = players.map(({ name }) => name.trim().toLocaleLowerCase());
  if (players.length < PLAYERS.min) return `Add at least ${PLAYERS.min} people.`;
  if (names.includes('')) return 'Everyone needs a name.';
  if (new Set(names).size < names.length) return 'Two people have the same name.';
  return mystery ? null : 'Get the new case first.';
}

/** How far the book is, null when none is being made; leaving the screen stops it. */
function useMaking() {
  const { mutate, error } = useMakeMystery();
  const focused = useIsFocused();
  const busy = useRef(false);
  const stop = useRef<AbortController | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    // The Send screen opens over this one: a tap meanwhile would make a second book.
    if (focused) busy.current = false;
  }, [focused]);
  const make = (mystery: MysteryCase, players: readonly Player[]) => {
    if (busy.current) return;
    busy.current = true;
    const { signal } = (stop.current = new AbortController());
    setMaking(0);
    mutate(
      { mystery, players, signal, onProgress: setMaking },
      {
        // Not in place of this screen: another case with the same people is one tap away.
        onSuccess: (id) => router.push({ pathname: '/books/send/[id]', params: { id } }),
        onError: () => {
          busy.current = false;
        },
        onSettled: () => setMaking(null),
      },
    );
  };
  return { making, error, make, cancel: () => stop.current?.abort() };
}

const styles = StyleSheet.create({
  wait: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  centered: { textAlign: 'center' },
});
